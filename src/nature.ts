import { bankSection, fitBank } from './fields'
import { model, surface, coastalMaterial } from './coastalModel'
import type { Models } from './models'
import { distanceTo, radiusFor } from './placement'
import type { Part } from './structures'
import * as THREE from 'three'

const TAU = 2 * Math.PI
const GRID = 321
const STEP = 100 / (GRID - 1)

// Stateless scatter keeps every clump outside the edited area exactly where it was.
function noise(key: number) {
  key = Math.imul(key ^ (key >>> 16), 0x7feb352d)
  key = Math.imul(key ^ (key >>> 15), 0x846ca68b)
  return ((key ^ (key >>> 16)) >>> 0) / 4294967296
}

function gorse() {
  const { add, finish } = model()
  add(
    new THREE.IcosahedronGeometry(0.82).scale(1, 0.98, 0.94).translate(0.18, 0.31, 0),
    0xfffbbf,
    surface.gorse,
    0.63,
  )
  add(new THREE.IcosahedronGeometry(0.62).translate(-0.5, 0.22, 0.2), 0xdede94, surface.gorse, 0.61)
  return finish()
}

const needles = [0x275e43, 0x367348, 0x2a6349, 0x49753e, 0x306149, 0x447b47]
const foliage = [0x889f49, 0x62874b, 0x72934a, 0x839f52, 0x63935a, 0x9fad50]
const granite = [0xa09990, 0x818087, 0x746f69, 0x9b9284, 0x676973]
const scrub = [0x648838, 0x829338, 0x9eaa39, 0x8fa243, 0x48762e]

export function createNature(
  scene: THREE.Scene,
  heights: Float32Array,
  sand: Float32Array,
  trees: Uint8Array,
  sample: (x: number, z: number) => number,
  riverLevel: (x: number, z: number) => number,
  models: Models,
) {
  const { material, season } = coastalMaterial()
  function instances(name: string, geometry: THREE.BufferGeometry, capacity: number) {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    // Fixed field, variable instance count. Avoid stale bounds after a stroke.
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  }
  const banks = instances('Turf and stone field hedges', bankSection(), 256)
  const pines = instances('Pines', models.pine, 16590)
  const oaks = instances('Broadleaves', models.oak, 16590)
  const rocks = instances('Rocks', models.rock, 2048)
  const shrubs = instances('Shrubs', gorse(), 4096)
  const beacon = new THREE.Mesh(models.lighthouse, material)
  beacon.name = 'Lighthouse'
  beacon.castShadow = beacon.receiveShadow = true
  beacon.rotation.y = -0.32
  scene.add(beacon)

  const transform = new THREE.Object3D()
  const color = new THREE.Color()
  function place(
    mesh: THREE.InstancedMesh,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    key: number,
    palette: number[],
  ) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    transform.position.set(x, y, z)
    transform.scale.set(w, h, d)
    transform.rotation.y = noise(key + 8) * TAU
    transform.updateMatrix()
    mesh.setMatrixAt(mesh.count, transform.matrix)
    color.setHex(palette[Math.floor(noise(key + 9) * palette.length)])
    mesh.setColorAt(mesh.count++, color)
  }

  function forest(seed: number) {
    pines.count = oaks.count = 0
    for (let i = 0; i < trees.length && pines.count + oaks.count < pines.instanceMatrix.count; i++) {
      if (!trees[i] || heights[i] <= 0) continue
      const key = Math.imul(i, 127) ^ Math.imul(seed, 599) ^ (trees[i] << 8)
      const x = (i % GRID) * STEP - 50
      const z = Math.floor(i / GRID) * STEP - 50
      if (riverLevel(x, z) > heights[i]) continue
      const h = (1.25 + 1.84 * noise(key)) * Math.min(1, 0.28 + trees[i] * 0.18)
      const w = h * (0.75 + 0.34 * noise(key + 1))
      const oak = noise(key + 3) < (heights[i] < 5 ? 0.53 : 0.21)
      if (oak) place(oaks, x, heights[i], z, w * 0.86, h * 0.84, w * 0.79, key, foliage)
      else place(pines, x, heights[i], z, w, h, w, key, needles)
    }
  }

  function scatter(seed: number, lx: number, lz: number, parts: Part[]) {
    rocks.count = shrubs.count = 0
    // Granite outcrops cluster around the tidal rock. Sample the edited
    // shoreline so lowering the ward also removes its half-submerged ledges.
    const keep = parts.find((p) => p.royal && p.kind === 'castle')
    if (keep) {
      for (let i = 0; i < 11; i++) {
        const angle = i * 2.4 + 0.65
        const key = seed + i * 3781
        const size = 0.56 + noise(key + 13) * 0.71
        for (let j = 0; j < 5; j++) {
          const k = key + j * 153
          const heading = angle + (noise(k + 2) - 0.5) * 0.39
          const r = 4.92 + noise(k + 3) * 1.02
          const x = keep.a.x + (r * Math.sin(heading)) / 0.94,
            z = keep.a.z + (r * Math.cos(heading)) / 1.09
          if (Math.max(Math.abs(x), Math.abs(z)) > 49) continue
          const y = sample(x, z)
          const w = size * (j === 0 ? 1 : 0.24 + 0.44 * noise(k))
          if (
            y < -0.76 * w ||
            y > 1.38 ||
            parts.some((part) => distanceTo(part, { x, z }) < w + radiusFor(part.kind))
          )
            continue
          const cell = Math.round((x + 50) / STEP) + GRID * Math.round((z + 50) / STEP)
          if (trees[cell] || sand[cell] > 0.15) continue
          place(
            rocks,
            x,
            y,
            z,
            w * (1.1 + noise(k + 8) * 0.41),
            w * (0.75 + 0.56 * noise(k + 6)),
            w * 0.76,
            k,
            granite,
          )
        }
      }
    }
    for (let i = 0; i < 3000; i++) {
      const key = Math.imul(seed, 719) + i * 131
      const cx = noise(key) * 92 - 46,
        cz = noise(key + 1) * 92 - 46
      const cy = sample(cx, cz)
      if (cy < -1 || (cx - lx) ** 2 + (cz - lz) ** 2 < 9) continue
      const slope =
        Math.abs(sample(cx - 0.5, cz) - sample(cx + 0.5, cz)) +
        Math.abs(sample(cx, cz - 0.5) - sample(cx, cz + 0.5))
      const stone = i < 950
      const shore = cy < 0.94
      if (stone ? !shore && (slope < 0.78 || cy > 5.5) : shore || cy > 8 || slope > 0.84) continue
      const size = noise(key + 2)
      const radius = stone ? 0.15 + size ** 3 * (shore ? 1.42 : 0.68) : 0.12 + size * 0.3
      const count = 1 + Math.floor(noise(key + 3) * (stone ? 7 : 4))
      for (let j = 0; j < count; j++) {
        const k = key + 10 * (j + 1)
        const a = noise(k) * TAU
        const r = j ? radius * (1 + noise(k + 1) * 1.9) : 0
        const x = cx + Math.cos(a) * r,
          z = cz + Math.sin(a) * r
        if (Math.max(Math.abs(x), Math.abs(z)) >= 50) continue
        const cell = Math.round((x + 50) / STEP) + GRID * Math.round((z + 50) / STEP)
        if (sand[cell] > 0.15 || trees[cell] || riverLevel(x, z) > heights[cell]) continue
        const y = sample(x, z)
        const w = j ? radius * (0.19 + 0.45 * noise(k + 2)) : radius
        const h = w * (0.44 + noise(k + 3) * (stone ? 0.92 : 0.65))
        if ((x - lx) ** 2 + (z - lz) ** 2 < (w + 2.43) ** 2) continue
        if (
          parts.some(
            (part) =>
              distanceTo(part, { x, z }) <
              w + (part.royal && part.kind === 'castle' ? 3.85 : radiusFor(part.kind)),
          )
        )
          continue
        if (stone && y > -0.65 * h) {
          place(rocks, x, y, z, w, h, w * 0.78, k, granite)
        } else if (!stone && y > 0.88) {
          place(shrubs, x, y, z, w, h, w, k, scrub)
        }
      }
    }
  }

  // During a drag only resample existing clumps. Re-evaluate habitat on release.
  function ground(mesh: THREE.InstancedMesh, min: number) {
    const m = mesh.instanceMatrix.array
    for (let i = 0; i < mesh.count * 16; i += 16) {
      const y = sample(m[i + 12], m[i + 14])
      m[i + 13] = y > min ? y : -5
    }
  }
  function upload(mesh: THREE.InstancedMesh, colors: boolean) {
    // Capacity supports very dense forests. Send only the occupied prefix.
    if (!mesh.count) return
    mesh.instanceMatrix.clearUpdateRanges()
    mesh.instanceMatrix.addUpdateRange(0, 16 * mesh.count)
    mesh.instanceMatrix.needsUpdate = true
    if (colors && mesh.instanceColor) {
      mesh.instanceColor.clearUpdateRanges()
      mesh.instanceColor.addUpdateRange(0, 3 * mesh.count)
      mesh.instanceColor.needsUpdate = true
    }
  }
  function update(seed: number, lighthouseX: number, lighthouseZ: number, full: boolean, parts: Part[]) {
    const y = sample(lighthouseX, lighthouseZ)
    beacon.position.set(lighthouseX, y, lighthouseZ)
    beacon.visible = y > 0
    banks.visible = seed === 2471
    if (!banks.visible) banks.count = 0
    if (banks.visible) {
      if (full) fitBank(banks, parts, sample, riverLevel, sand, trees)
      else ground(banks, 0.79)
      upload(banks, full)
    }
    forest(seed)
    if (full) scatter(seed, lighthouseX, lighthouseZ, parts)
    else {
      ground(rocks, -2)
      ground(shrubs, 0.1)
    }
    upload(pines, true)
    upload(oaks, true)
    upload(rocks, full)
    upload(shrubs, full)
  }
  return { update, season }
}
