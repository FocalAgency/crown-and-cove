import * as THREE from 'three'
import { capacity, underStandard } from './placement'
import type { World } from './world'

// A fictional house badge, drawn locally so the cloth stays sharp even at the closest zoom.
function crownCloth() {
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 480
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#a20f28'
  ctx.fillRect(0, 0, 768, 480)
  ctx.fillStyle = ctx.strokeStyle = '#ffd167'
  for (const inset of [14, 27]) {
    ctx.lineWidth = inset === 14 ? 8 : 3
    ctx.strokeRect(inset, inset, 768 - inset * 2, 480 - inset * 2)
  }
  const gem = (x: number, y: number, r: number) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const x of [125, 643])
    for (const y of [123, 357]) {
      ctx.save()
      ctx.translate(x, y)
      ctx.fill(new Path2D('M0 -49 Q6 -6 40 0 Q6 6 0 49 Q-6 6 -40 0 Q-6 -6 0 -49Z'))
      ctx.restore()
    }
  ctx.translate(384, 240)
  ctx.fill(
    new Path2D(
      'M-139 63 L-190 -89 Q-74 50 -100 -67 Q-49 4 0 -139 Q49 4 100 -67 Q74 50 190 -89 L139 63 Q0 35 -139 63Z',
    ),
  )
  ctx.fill(new Path2D('M-138 82 Q0 54 138 82 L134 131 Q0 103 -134 131Z'))
  for (const x of [-190, -100, 0, 100, 190])
    gem(x, x === 0 ? -142 : Math.abs(x) === 100 ? -78 : -95, x === 0 ? 20 : 13)
  ctx.fillStyle = '#860e26'
  for (const x of [-108, -54, 0, 54, 108]) gem(x, 92 + x * x * 0.00072, 10)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function createStandard(scene: THREE.Scene, world: World) {
  const group = new THREE.Group()
  group.name = 'Royal standard'
  const staff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.037, 0.066, 4.54, 12),
    new THREE.MeshLambertMaterial({ color: 0xc5ab7e }),
  )
  staff.position.y = 1.96
  const brass = new THREE.Mesh(
    new THREE.SphereGeometry(0.098, 12, 8),
    new THREE.MeshPhongMaterial({ color: 0xe4aa41, shininess: 25 }),
  )
  brass.position.y = 4.25
  const fabric = new THREE.PlaneGeometry(1, 1, 32, 8)
  const flag = new THREE.Mesh(
    fabric,
    new THREE.MeshLambertMaterial({ map: crownCloth(), side: THREE.DoubleSide, emissive: 0x100500 }),
  )
  // The keep flies the same cloth at a smaller scale, in the same prevailing wind.
  const keeps = new THREE.InstancedMesh(fabric, flag.material, capacity)
  keeps.castShadow = true
  keeps.frustumCulled = false
  keeps.count = 0
  keeps.name = 'Castle standards'
  scene.add(keeps)
  const pose = new THREE.Matrix4()
  function castles(
    plans: {
      part: { kind: string; a: { x: number; z: number } }
      profile: number[]
      cos: number
      sin: number
    }[],
  ) {
    keeps.count = 0
    for (const { part, profile, cos, sin } of plans) {
      if (part.kind !== 'castle') continue
      pose.makeScale(0.33, 0.33, 0.33)
      pose.setPosition(
        part.a.x - sin * 0.33,
        Math.max(...profile) + 4.69 - 4.11 * 0.33,
        part.a.z - cos * 0.33,
      )
      keeps.setMatrixAt(keeps.count++, pose)
    }
    keeps.instanceMatrix.needsUpdate = true
  }
  group.add(staff, brass, flag)
  for (const part of group.children) part.castShadow = true
  scene.add(group)
  const { position, uv } = fabric.attributes
  let previous = -1
  let clear = true
  function sync() {
    const { lightX, lightZ, sample } = world.e
    const x = lightX() + 1.65,
      z = lightZ() + 0.72
    clear = !world.parts.some((p) => underStandard(p, lightX(), lightZ()))
    group.position.set(x, sample(x, z), z)
  }
  function update(t: number, level: number) {
    group.visible =
      clear && group.position.y > level && world.e.sample(world.e.lightX(), world.e.lightZ()) > level
    if ((!group.visible && !keeps.count) || t === previous) return
    previous = t
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i)
      const phase = u * 8 - t * 3.35 + v * 0.75
      const gust = Math.sin(phase) + 0.3 * Math.sin(phase * 1.87 + v)
      position.setXYZ(
        i,
        0.04 + u * 2.65,
        2.48 + v * 1.63 - 0.22 * u + 0.065 * u * u * Math.sin(phase + 1.5),
        u * (0.21 * gust - 0.32),
      )
    }
    position.needsUpdate = true
    fabric.computeVertexNormals()
  }
  return { sync, update, castles }
}
