import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { model, surface } from './coastalModel'
import { distanceTo, radiusFor } from './placement'
import type { Part } from './structures'

// Survey lines for the two enclosed fields on the original island. The other
// seeds have different shorelines, so do not inherit these man-made boundaries.
const east = [
  [13.2, 10.2],
  [15.8, 11.7],
  [18.8, 12.9],
  [21.1, 14.3],
  [23.3, 14.1],
  [26, 12.9],
]
const south = [
  [15.8, 11.7],
  [14.8, 13.5],
  [15, 15.4],
  [16.6, 16.7],
  [20.3, 17.1],
  [21.1, 14.3],
]
const west = [
  [-20.6, 13.4],
  [-19.1, 15.7],
  [-16.1, 17],
  [-14.3, 19.9],
]
const north = [
  [-19.1, 15.7],
  [-20.2, 16.9],
  [-19.8, 18.1],
  [-17.7, 19.4],
]
const lines = [east, south, west, north]
const plot = (line: number[][]) => new THREE.SplineCurve(line.map(([x, z]) => new THREE.Vector2(x, z)))

export function lanes() {
  const c = document.createElement('canvas')
  c.width = 1536
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.scale(20, 20)
  ctx.translate(38.4, 2)
  ctx.fillStyle = '#000'
  ctx.fillRect(-39, -2, 78, 26)
  ctx.fillStyle = '#00cb00'
  for (const field of [south, [...north, west[3], west[2]]]) {
    ctx.beginPath()
    for (const p of field) ctx.lineTo(p[0], p[1])
    ctx.fill()
  }
  ctx.lineCap = 'round'
  ctx.lineWidth = 0.58
  ctx.strokeStyle = '#ff0000'
  for (const route of [
    [
      [29.68, 5],
      [28.9, 5.6],
      [26.6, 6.4],
      [24.1, 8.4],
      [23.2, 10.5],
      [21.6, 11.6],
      [18.6, 11.1],
      [16.1, 9.3],
      [14.9, 6.2],
      [13.1, 4.5],
      [12.1, 2.1],
      [10.2, 0.66],
      [8.8, 0.4],
    ],
    [
      [-30, 10.3],
      [-28.8, 9.6],
      [-27.4, 8.6],
      [-26.4, 7.4],
    ],
    [
      [-16.4, 14.6],
      [-17.9, 15],
      [-19.1, 14.2],
      [-20.3, 12.7],
      [-21.4, 12],
      [-23.1, 11.2],
      [-25.4, 10.6],
      [-27.4, 8.6],
    ],
    [
      [-16.4, 14.6],
      [-15.1, 15.8],
      [-12.4, 17.2],
      [-11.5, 18.8],
      [-11.9, 20.7],
    ],
  ]) {
    ctx.beginPath()
    for (const p of plot(route).getPoints(160)) ctx.lineTo(p.x, p.y)
    ctx.stroke()
  }
  const map = new THREE.CanvasTexture(c)
  map.flipY = false
  return map
}

export function bankSection() {
  const m = model()
  for (let i = 0; i < 3; i++) {
    const block = new RoundedBoxGeometry(0.348, i === 0 ? 0.32 : 0.144, 0.36 - i * 0.039, 1, 0.031)
    m.add(
      block.rotateY(0.055 * Math.sin(i * 8)).translate(0, i === 0 ? -0.044 : 0.039 + 0.139 * i, 0),
      [0x645f52, 0x968b76, 0xaca18e][i],
      surface.rock,
    )
  }
  for (let j = -1; j <= 1; j++) {
    const crown = new THREE.IcosahedronGeometry(0.182, 0).scale(1, 0.91, 0.97)
    m.add(
      crown.translate(j * 0.095, 0.406 + 0.04 * Math.cos(j * 2), j * 0.036),
      j === 1 ? 0x738633 : 0x546625,
      j === 1 ? surface.gorse : surface.leaf,
    )
  }
  return m.finish()
}

const links = lines.flatMap((line) => {
  const spline = plot(line)
  const count = Math.ceil(spline.getLength() / 0.32)
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count,
      { x, y: z } = spline.getPointAt(t)
    const dir = spline.getTangentAt(t)
    return {
      x,
      z,
      yaw: -dir.angle(),
      scale: spline.getLength() / count / 0.32,
      opening: i === Math.floor(count * 0.53) || i === Math.floor(count * 0.53) + 1,
    }
  })
})
export function nearBank(x: number, z: number) {
  return links.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 0.28)
}
export function fitBank(
  mesh: THREE.InstancedMesh,
  parts: Part[],
  sample: (x: number, z: number) => number,
  stream: (x: number, z: number) => number,
  sand: Float32Array,
  trees: Uint8Array,
) {
  const pose = new THREE.Object3D()
  const color = new THREE.Color()
  mesh.count = 0
  for (const link of links) {
    const { x, z, yaw, scale, opening } = link
    const y = sample(x, z)
    const i = Math.round((z + 50) * 3.2) * 321 + Math.round((x + 50) * 3.2)
    if (opening || y < 1 || sand[i] > 0.13 || trees[i] || stream(x, z) > y) continue
    if (parts.some((p) => distanceTo(p, link) < radiusFor(p.kind) + 0.31)) continue
    const dx = 0.16 * Math.cos(yaw),
      dz = -0.16 * Math.sin(yaw)
    const slope = sample(x + dx, z + dz) - sample(x - dx, z - dz)
    if (Math.abs(slope) > 0.18 || Math.abs(sample(x + dz, z - dx) - sample(x - dz, z + dx)) > 0.22) continue
    pose.position.set(x, y, z)
    pose.rotation.set(0, yaw, Math.atan(slope / 0.32), 'YXZ')
    pose.scale.set(scale, 1 + 0.089 * Math.sin(x * 9 + z * 31), 1)
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count, pose.matrix)
    mesh.setColorAt(mesh.count++, color.setScalar(0.88 + 0.21 * Math.cos(x * 4 + z * 9)))
  }
}
