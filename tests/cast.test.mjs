import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

test('Blender cast retains articulated limbs, paint and clean silhouettes after compression', async () => {
  const data = await readFile(new URL('../src/cast.glb', import.meta.url))
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')
  const people = ['farmer', 'fisher', 'baker', 'merchant', 'king', 'guard']
  const deer = ['buck', 'doe', 'fawn']
  for (const role of [...people, ...deer, 'mackerel']) {
    const mesh = scene.getObjectByName(role)
    assert.ok(mesh?.isMesh, role)
    const g = mesh.geometry
    g.computeBoundingBox()
    const { min, max } = g.boundingBox
    if (role === 'mackerel') assert.ok(Math.abs(max.z - min.z - 0.6) < 0.005 && max.y < 0.09 && min.y > -0.09)
    else assert.ok(Math.abs(min.y) < 0.035 && max.y > 0.88 && max.y < 1.6, role + ' ground and scale')
    const { position, normal, color, _kind: joint } = g.attributes
    const bones = new Set(joint.array)
    for (let i = 0; i < (role === 'mackerel' ? 4 : people.includes(role) ? 10 : 15); i++) {
      if (i === 5 && ['doe', 'fawn'].includes(role)) continue
      assert.ok(bones.has(i), role + ' joint ' + i)
    }
    assert.ok(color && normal && position.count === joint.count)
    assert.ok(g.index.count / 3 <= 7500, role + ' polygon budget')
    const point = (i) => new Vector3().fromBufferAttribute(position, g.index.getX(i))
    for (let i = 0; i < g.index.count; i += 3) {
      const a = point(i)
      const area = point(i + 1)
        .sub(a)
        .cross(point(i + 2).sub(a))
        .lengthSq()
      assert.ok(area > 0, role + ' collapsed triangle ' + i / 3)
      const j = joint.getX(g.index.getX(i))
      assert.ok(Number.isInteger(j) && j >= 0 && j <= 14)
      assert.equal(joint.getX(g.index.getX(i + 1)), j)
      assert.equal(joint.getX(g.index.getX(i + 2)), j)
    }
  }
})
