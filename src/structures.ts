import type { Cast } from './actors'
import type { Models } from './models'
import * as THREE from 'three'
import { createSettlements } from './settlements'
import { isSpan, radiusFor } from './placement'

import {
  masonry,
  surfaceID,
  stone,
  ashlar,
  slate,
  slateDark,
  oak,
  teak,
  dark,
  boards,
  piling,
  granite,
  glass,
  gravel,
  soil,
  grain,
} from './masonry'

export type Point = { x: number; z: number }
export type Part = {
  kind: 'bridge' | 'pier' | 'cabin' | 'road' | 'farm' | 'mill' | 'village' | 'castle'
  a: Point
  b: Point
  born?: number
  shore?: number
  royal?: boolean
}

type Sample = (x: number, z: number) => number

const cap = 0xc89954,
  iron = 0x303637
// Each plan uses local +z from the entrance to the far bank, or toward a cabin door.
function plan(part: Part, sample: Sample) {
  const { a, b, kind } = part
  const angle = Math.atan2(b.x - a.x, b.z - a.z)
  const cos = Math.cos(angle),
    sin = Math.sin(angle)
  const ground = (x: number, z: number) => sample(a.x + cos * x + sin * z, a.z - sin * x + cos * z)
  const length = Math.min(30, Math.max(0.15, Math.hypot(b.x - a.x, b.z - a.z)))
  const profile: number[] = []
  if (!isSpan(kind)) {
    const size = kind === 'cabin' ? 1.11 : radiusFor(kind) * 0.82
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) profile.push(ground((i * size) / 3, (j * size * 0.85) / 3))
  } else {
    const count = Math.ceil(length / 0.33)
    for (let i = 0; i <= count; i++) {
      const z = (length * i) / count
      profile.push(kind === 'road' ? ground(0, z) : Math.max(ground(-0.62, z), ground(0, z), ground(0.62, z)))
    }
  }
  return { part, angle, cos, sin, length, profile, ground }
}
type Plan = ReturnType<typeof plan>

// Small groups of spiky stems share the same buffer across the island.
function wheat() {
  const positions: number[] = []
  for (let i = 0; i < 12; i++) {
    const x = ((i % 3) - 1) * 0.316 + 0.06 * Math.sin(i * 7),
      z = (Math.floor(i / 3) - 1.5) * 0.255
    const top = 0.433 + 0.16 * Math.cos(i * 134)
    for (let k = 0; k < 4; k++) {
      const a = k * halfPi,
        b = a + halfPi
      positions.push(
        x + 0.24 * Math.cos(a),
        -0.52,
        z + 0.204 * Math.sin(a),
        x - 0.17 * Math.sin(i),
        top,
        z + 0.109 * Math.sin(i * 5),
        x + 0.24 * Math.cos(b),
        -0.52,
        z + 0.204 * Math.sin(b),
      )
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.computeVertexNormals()
  return g
}

// Shared primitive batches keep all settlements instanced. Preview is independent.
const shapes = [
  () => new THREE.BoxGeometry(),
  () => new THREE.CylinderGeometry(0.5, 0.5, 1, 20),
  () => new THREE.CylinderGeometry(0.32, 0.5, 1, 20),
  wheat,
]
const cottageShape = shapes.length,
  millShape = cottageShape + 1,
  rotorShape = millShape + 1

function batch(scene: THREE.Scene, ghost: boolean, models: Models) {
  const assets = [models.cottage, models.mill, models.sails]

  const light = { value: 0 }
  const material = ghost
    ? new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    : masonry(light)
  const painted = ghost ? material : masonry(light, true)
  const transform = new THREE.Object3D(),
    color = new THREE.Color()
  let previous = ''
  function make(shape: number, capacity: number) {
    const baked = shape >= shapes.length
    const geometry = baked ? assets[shape - shapes.length] : shapes[shape]()
    if (!baked)
      geometry.setAttribute('surfaceID', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1))
    const m = new THREE.InstancedMesh(geometry, baked ? painted : material, capacity)
    m.name = ghost ? 'Construction preview' : 'Buildings and crossings'
    m.castShadow = m.receiveShadow = !ghost
    m.frustumCulled = false
    m.count = 0
    m.visible = false
    scene.add(m)
    return m
  }
  const meshes = Array.from({ length: shapes.length + assets.length }, (_, i) => make(i, i === 0 ? 256 : 16))
  const owners = meshes.map(() => [] as number[])
  function grow(shape: number) {
    const old = meshes[shape],
      next = make(shape, old.count * 2)
    next.count = old.count
    next.instanceMatrix.array.set(old.instanceMatrix.array)
    if (old.instanceColor) {
      next.setColorAt(0, color)
      next.instanceColor!.array.set(old.instanceColor.array)
    }
    if (shape < shapes.length) {
      next.geometry.attributes.surfaceID.array.set(old.geometry.attributes.surfaceID.array)
      old.geometry.dispose()
    }
    old.dispose()
    scene.remove(old)
    meshes[shape] = next
    return next
  }
  function draw(plans: Plan[], valid = true, day = 0, weather = 'clear') {
    const key = JSON.stringify([
      valid,
      ...growth(plans, day, weather),
      ...plans.map((p) => [p.part, p.profile]),
    ])
    if (key === previous) return
    previous = key
    for (const m of meshes) m.count = 0
    plans.forEach((p, index) => {
      const {
        part: { a, kind },
        cos,
        sin,
        angle,
      } = p
      const box: Box = (x, y, z, w, h, d, paint, pitch = 0, roll = 0, turn = 0, shape = 0) => {
        let mesh = meshes[shape]
        if (mesh.count === mesh.instanceMatrix.count) mesh = grow(shape)
        transform.position.set(a.x + cos * x + sin * z, y, a.z - sin * x + cos * z)
        transform.rotation.set(pitch, angle + turn, roll, 'YXZ')
        transform.scale.set(w, h, d)
        transform.updateMatrix()
        mesh.setMatrixAt(mesh.count, transform.matrix)
        owners[shape][mesh.count] = index
        if (shape < shapes.length)
          mesh.geometry.attributes.surfaceID.setX(mesh.count, surfaceID(paint, shape === 1 || shape === 2))
        color.setHex(ghost ? (valid ? 0x8affd3 : 0xff6b56) : paint)
        mesh.setColorAt(mesh.count++, color)
      }
      if (kind === 'cabin') cabin(p, box)
      else if (kind === 'bridge' || kind === 'pier') crossing(p, box)
      else if (kind === 'road') road(p, box)
      else if (kind === 'mill') mill(p, box, ghost)
      else if (kind === 'farm') farm(p, box, stage(p.part, day, weather))
      else if (kind === 'castle') castle(p, box)
      else village(p, box, stage(p.part, day, weather))
    })
    for (const m of meshes) {
      m.visible = m.count > 0
      m.boundingSphere = null
      m.instanceMatrix.needsUpdate = true
      if (m.geometry.attributes.surfaceID instanceof THREE.InstancedBufferAttribute)
        m.geometry.attributes.surfaceID.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
  function pick(raycaster: THREE.Raycaster) {
    const hit = raycaster.intersectObjects(
      meshes.filter((m) => m.visible),
      false,
    )[0]
    if (hit?.instanceId === undefined) return -1
    return owners[meshes.findIndex((m) => m === hit.object)][hit.instanceId]
  }
  return { draw, pick, light }
}
type Box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  paint: number,
  pitch?: number,
  roll?: number,
  turn?: number,
  shape?: number,
) => void

function round(
  box: Box,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  paint: number,
  taper = false,
) {
  box(x, y, z, width, height, width, paint, 0, 0, 0, taper ? 2 : 1)
}
const halfPi = Math.PI / 2

// Compose each local facade with the orientation of the whole site.
function local(box: Box, x: number, y: number, z: number, turn = 0, scale = 1): Box {
  const sin = Math.sin(turn) * scale,
    cos = Math.cos(turn) * scale
  return (u, v, w, width, height, depth, paint, pitch, roll, yaw = 0, shape) => {
    box(
      x + cos * u + sin * w,
      y + v * scale,
      z - sin * u + cos * w,
      width * scale,
      height * scale,
      depth * scale,
      paint,
      pitch,
      roll,
      turn + yaw,
      shape,
    )
  }
}
// The Blender steps end at z=1.46. Bed them into the slope and extend
// the flight only where the front path falls below the last tread.
function cottage(box: Box, ground: Sample, floor: number, tint = 0xffffff, x = 0, z = 0, yaw = 0, scale = 1) {
  const house = local(box, x, floor, z, yaw, scale)
  house(0, 0, 0, 1, 1, 1, tint, 0, 0, 0, cottageShape)
  // Stepped buttresses, a sill and low cellar lights give exposed
  // downhill walls a foundation sized to the slope.
  for (let side = 0; side < 4; side++) {
    const turn = side * halfPi
    const face = local(house, 0, 0, 0, turn)
    const half = side % 2 ? 1.16 : 0.948
    const at = (u: number, v: number) =>
      (ground(
        x + scale * (u * Math.cos(yaw + turn) + v * Math.sin(yaw + turn)),
        z + scale * (v * Math.cos(yaw + turn) - u * Math.sin(yaw + turn)),
      ) -
        floor) /
      scale
    const bottom = at(0, half)
    if (bottom > -0.69) continue
    const span = side % 2 ? 1.893 : 2.314
    face(0, -0.184, half, span, 0.105, 0.131, ashlar)
    for (const sign of [-1, 1]) {
      const u = sign * (span / 2 - 0.168)
      const h = -at(u, half + 0.072) + 0.08
      if (h < 0.38) continue
      face(u, -h * 0.5 - 0.1, half, 0.212, h - 0.2, 0.217, granite)
      face(u, -0.265, half, 0.239, 0.105, 0.25, ashlar)
      if (h > 1.03) face(u, -h * 0.5 - 0.4, half + 0.068, 0.251, h - 0.66, 0.302, stone)
    }
    if (side !== 0 && bottom < -0.99) {
      face(0, -0.618, half, 0.513, 0.4, 0.132, ashlar)
      face(0, -0.626, half + 0.078, 0.373, 0.268, 0.042, iron)
      for (const u of [-0.094, 0, 0.094]) face(u, -0.628, half + 0.106, 0.022, 0.268, 0.031, stone)
    }
  }
  const height = (run: number) =>
    (ground(x + scale * run * Math.sin(yaw), z + scale * run * Math.cos(yaw)) - floor) / scale
  const base = Math.min(height(0.98), height(1.44)) - 0.16
  if (base < -0.24) house(0, (base - 0.17) / 2, 1.187, 0.887, -0.17 - base, 0.49, stone)
  for (let i = 1; i <= 5; i++) {
    const run = 1.34 + 0.22 * i,
      top = -0.09 - 0.14 * i
    const bottom = Math.min(height(run), height(run + 0.11))
    if (top <= bottom) break
    const depth = top - bottom + 0.15
    house(0, top - depth / 2, run, 0.93, depth, 0.224, stone)
    house(0, top + 0.012, run + 0.014, 0.975, 0.037, 0.22, 0xdbc89d)
    if (i <= 4) {
      for (const side of [-1, 1]) {
        house(side * 0.446, top + 0.178, run, 0.067, 0.391, 0.071, teak)
        house(side * 0.446, top + 0.39, run, 0.095, 0.064, 0.09, oak)
        house(side * 0.446, top + 0.415, run - 0.108, 0.075, 0.065, 0.273, oak, 0.566)
      }
    }
  }
}
function cabin({ profile, part, ground }: Plan, box: Box) {
  const floor = Math.max(...profile, (part.shore ?? 0) + 0.06) + 0.13
  const bottom = Math.min(...profile) - 0.3
  box(0, (floor + bottom) / 2, 0, 2.3, floor - bottom, 1.87, stone)
  cottage(box, ground, floor)
}

function deckProfile({ length, profile, part }: Plan) {
  const bridge = part.kind === 'bridge'
  const datum = part.shore ?? 0
  const start = Math.max(profile[0], datum + 0.08) + 0.17
  const end = bridge ? Math.max(profile[profile.length - 1], datum + 0.08) + 0.17 : datum + 0.49
  const rise = bridge ? Math.min(1.45, length * 0.092) : 0
  const deck = profile.map((land, i) => {
    const t = i / (profile.length - 1)
    return Math.max(land + 0.16, start + (end - start) * t + 4 * rise * t * (1 - t))
  })
  // Keep planks above uneven banks without a step change at each terrain cell.
  for (let i = 1; i < deck.length; i++) deck[i] = Math.max(deck[i], deck[i - 1] - 0.18)
  for (let i = deck.length - 2; i >= 0; i--) deck[i] = Math.max(deck[i], deck[i + 1] - 0.18)
  function at(z: number) {
    const k = Math.max(0, Math.min(z / length, 1)) * (deck.length - 1)
    const i = Math.min(Math.floor(k), deck.length - 2)
    return deck[i] + (k - i) * (deck[i + 1] - deck[i])
  }
  return at
}

// Each arch has its own spring line. Sampling the deck above each voussoir
// keeps the stonework attached after either bank is raised or lowered.
function royalCrossing({ length, profile }: Plan, at: (z: number) => number, box: Box) {
  // Overlap each bank with a full-width sill. Allow for the slight
  // difference between the last arch's tangent and the court paving.
  for (const end of [0, length]) {
    const sign = end === 0 ? -1 : 1
    const tread = at(end)
    box(0, tread - 0.21, end + 0.16 * sign, 1.37, 0.392, 0.36, granite)
    box(0, tread + 0.003, end + 0.145 * sign, 1.38, 0.086, 0.29, ashlar)
  }
  const n = profile.length - 1
  const spans = Math.max(1, Math.round(length / 3.8))
  const span = length / spans
  for (let i = 0; i < n; i++) {
    const dz = length / n,
      z = i * dz,
      dy = at(z + dz) - at(z)
    const pitch = -Math.atan2(dy, dz),
      run = Math.hypot(dz, dy) + 0.008
    const segment = local(box, 0, at(z) + dy / 2, z + dz / 2)
    segment(0, -0.052, 0, 1.39, 0.23, run, ashlar, pitch)
    for (const side of [-1, 1]) {
      segment(0.62 * side, 0.17, 0, 0.15, 0.253, run, ashlar, pitch)
      segment(0.62 * side, 0.313, 0, 0.189, 0.057, run, 0xead6ae, pitch)
      segment(0.68 * side, -0.129, 0, 0.13, 0.094, run, granite, pitch)
    }
  }
  for (let i = 0; i <= spans; i++) {
    const z = i * span,
      y = at(z)
    const depth = Math.max(2.2, y + 2.5)
    box(0, y - depth / 2 - 0.132, z, 1.4, depth, 0.478, granite)
    for (const side of [-1, 1]) {
      const pier = local(box, side * 0.62, y, z)
      pier(0, -depth / 2 - 0.15, 0, 0.37, depth, 0.4, stone, 0, 0, Math.PI / 4)
      pier(0, -0.284, 0, 0.406, 0.145, 0.47, ashlar)
      pier(0, 0.147, 0, 0.254, 0.601, 0.26, stone)
      pier(0, 0.432, 0, 0.301, 0.073, 0.302, ashlar)
      round(pier, 0, 0.512, 0, 0.21, 0.111, iron, true)
      pier(0, 0.653, 0, 0.137, 0.202, 0.138, glass)
      for (const x of [-0.064, 0.064])
        for (const offset of [-0.064, 0.064]) pier(x, 0.653, offset, 0.021, 0.202, 0.021, iron)
      round(pier, 0, 0.786, 0, 0.237, 0.099, 0xe9a630, true)
      round(pier, 0, 0.865, 0, 0.079, 0.099, cap, true)
    }
    if (i === spans) break
    const radius = span * 0.5 - 0.164
    const arc = (j: number) => {
      const angle = (Math.PI * j) / 13
      const run = z + span / 2 - radius * Math.cos(angle)
      const height = at(run) - 0.426 - radius * 0.745 * (1 - Math.sin(angle))
      return { run, height }
    }
    for (let j = 0; j < 13; j++) {
      const a = arc(j),
        b = arc(j + 1)
      const dz = b.run - a.run,
        dy = b.height - a.height,
        centre = (a.run + b.run) / 2
      const base = (a.height + b.height) / 2,
        top = at(centre) - 0.081
      // Narrow vertical blocks close the spandrels behind the arch ring.
      box(0, (top + base) / 2, centre, 1.296, top - base, dz + 0.009, stone)
      const key = j === 6
      box(
        0,
        base,
        centre,
        key ? 1.536 : 1.443,
        key ? 0.41 : 0.308,
        Math.hypot(dy, dz) + 0.067,
        key ? 0xd7bf94 : ashlar,
        -Math.atan2(dy, dz),
      )
    }
  }
}

function crossing(p: Plan, box: Box) {
  const { length, profile } = p
  const bridge = p.part.kind === 'bridge'
  const at = deckProfile(p)
  if (bridge && p.part.royal) return royalCrossing(p, at, box)
  const width = bridge ? 1.39 : 1.75
  const n = profile.length - 1
  const profileY = (i: number) => at((i * length) / n)

  for (let i = 0; i < n; i++) {
    const y = (profileY(i) + profileY(i + 1)) * 0.5
    const dz = length / n,
      dy = profileY(i + 1) - profileY(i)
    const pitch = -Math.atan2(dy, dz)
    box(0, y, (i + 0.5) * dz, width, 0.126, Math.hypot(dz, dy) - 0.018, boards[i % 5], pitch)
  }
  const spans = Math.ceil(length / 1.44)
  for (let i = 0; i <= spans; i++) {
    const z = (length * i) / spans,
      y = at(z)
    const pile = i % 2 === 0 || i === spans
    const top = y + (bridge ? 0.79 : 0.36)
    for (const side of [-1, 1]) {
      const x = side * (width * 0.5 - 0.105)
      const base = pile ? Math.min(-2.6, y - 0.3) : y - 0.19
      const w = pile ? 0.18 : 0.116
      box(x, (top + base) / 2, z, w, top - base, w, pile ? piling : dark)
      box(x, top - 0.01, z, w + 0.046, 0.078, w + 0.046, oak)
      box(x, top - 0.12, z, w + 0.027, 0.091, w + 0.027, iron)
      if (pile) {
        // Through-bolts secure the outer stringers to the upright.
        box(x + side * 0.098, y - 0.15, z, 0.043, 0.123, 0.114, iron)
        box(x + side * 0.125, y - 0.15, z, 0.024, 0.057, 0.057, oak)
        box(x, y - 0.38, z, w + 0.019, 0.066, w + 0.019, iron)
        // Knees below the stringers brace the deck against the piles.
        for (const hand of [-1, 1]) {
          if ((i === 0 && hand === -1) || (i === spans && hand === 1)) continue
          const run = Math.min((length / spans) * 0.73, 0.886) * hand
          const rise = 0.84 + at(z + run) - y
          box(
            x,
            y - 1.012 + rise / 2,
            z + run / 2,
            0.144,
            0.139,
            Math.hypot(run, rise),
            teak,
            -Math.atan2(rise, run),
          )
        }
      }
      if (i === spans) continue
      const next = z + length / spans
      const dy = at(next) - y,
        dz = next - z
      const pitch = -Math.atan2(dy, dz)
      const beam = Math.hypot(dz, dy) + 0.045
      box(x, y + dy * 0.5 - 0.15, (z + next) * 0.5, 0.18, 0.23, beam, teak, pitch)
      if (bridge) {
        box(x, y + dy * 0.5 + 0.685, (z + next) * 0.5, 0.122, 0.11, beam, oak, pitch)
        box(x, y + dy * 0.5 + 0.34, (z + next) * 0.5, 0.073, 0.068, beam, dark, pitch)
      }
    }
    if (pile) box(0, y - 0.19, z, width + 0.18, 0.185, 0.24, dark)
  }
  if (!bridge) {
    // Forged cleats and a coil of hemp on the quay.
    for (const x of [-0.55, 0.55]) {
      box(x, at(length - 0.21) + 0.115, length - 0.21, 0.085, 0.14, 0.089, iron)
      box(x, at(length - 0.21) + 0.195, length - 0.21, 0.285, 0.065, 0.09, iron)
    }
    const z = Math.max(0.28, length - 0.52)
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6
      for (const r of [0.174, 0.222]) {
        box(
          0.31 + r * Math.cos(angle),
          at(z) + 0.094,
          z + r * Math.sin(angle),
          0.052,
          0.055,
          r * 0.563,
          0xb99868,
          0,
          0,
          -angle,
        )
      }
    }
    // Landing ladder below the lip at the end of the pier.
    for (const x of [-0.198, 0.198]) box(x, at(length) - 0.607, length + 0.13, 0.062, 1.74, 0.062, dark)
    for (let i = 0; i < 6; i++) box(0, at(length) - 0.18 - i * 0.241, length + 0.13, 0.429, 0.061, 0.069, oak)
  }
}

function stage(part: Part, day: number, weather: string) {
  const age = Math.max(0, day - (part.born ?? 0))
  if (part.kind === 'village') return Math.min(3, Math.floor(age))
  if (part.kind === 'farm') return Math.min(6, Math.floor(age * 2) + (weather === 'rain' ? 1 : 0))
  return 0
}
const growth = (plans: Plan[], day: number, weather: string) => plans.map((p) => stage(p.part, day, weather))

function road({ profile, length, ground }: Plan, box: Box) {
  const step = length / (profile.length - 1)
  for (let i = 1; i < profile.length; i++) {
    const z = (i - 0.5) * step,
      dy = profile[i] - profile[i - 1]
    const bank = ground(0.43, z) - ground(-0.43, z)
    const y = (profile[i] + profile[i - 1]) * 0.5
    box(
      0,
      y - 0.013,
      z,
      1,
      0.105,
      Math.hypot(step, dy) + 0.025,
      gravel,
      -Math.atan2(dy, step),
      Math.atan2(bank, 0.86),
    )
    if (i % 2 === 0) {
      const x = i % 4 ? -0.48 : 0.48
      box(
        x,
        ground(x, z) + 0.02,
        z,
        0.084 + 0.029 * Math.sin(z * 4),
        0.081,
        0.123 + 0.048 * Math.cos(z * 11),
        stone,
        0,
        0,
        0.447 * Math.sin(x * z),
      )
    }
  }
}
function mill({ profile }: Plan, box: Box, ghost: boolean) {
  const y = Math.max(...profile),
    low = Math.min(...profile) - 0.35
  round(box, 0, (y + low) / 2, 0, 2.07, y - low + 0.24, stone)
  box(0, y, 0, 1, 1, 1, 0xffffff, 0, 0, 0, millShape)
  if (ghost) box(0, y + 2.98, 1.195, 1, 1, 1, 0xffffff, 0, 0.49, 0, rotorShape)
}

function farm({ ground }: Plan, box: Box, stage: number) {
  // Long tilled beds, following the pitch of each short section of ground.
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      const x = i * 0.452,
        z = j * 0.394,
        h = ground(x, z)
      const grade = ground(x, z + 0.195) - ground(x, z - 0.195)
      const pitch = -Math.atan2(grade, 0.39)
      const bank = Math.atan2(ground(x + 0.223, z) - ground(x - 0.223, z), 0.446)
      box(x, h - 0.038, z, 0.464, 0.123, Math.hypot(0.418, grade), soil, pitch, bank)
      const height = (0.095 + 0.068 * stage) * (0.91 + 0.13 * Math.cos(i * 13 + j * 27))
      for (const s of [-1, 1]) {
        const u = x + 0.092 * s
        const a = 0.057 * Math.sin(i * 37 + j * 17 + s)
        box(
          u,
          ground(u, z) + height * 0.491,
          z,
          0.241,
          height * 1.15,
          0.459,
          grain[(stage < 4 ? 0 : 2) + Math.abs((j + i * 3) % 2)],
          pitch,
          a,
          a * 3,
          3,
        )
      }
    }
  for (const side of [-1, 1]) {
    const x = 1.664 * side
    for (let i = -2; i <= 2; i++) {
      const z = i * 0.719
      box(x, ground(x, z) + 0.183, z, 0.083, 0.644, 0.083, teak, 0, i * 0.019)
      if (i === 2) continue
      const y = ground(x, z),
        dy = ground(x, z + 0.719) - y
      for (const gap of [0.186, 0.413])
        box(x, y + dy * 0.5 + gap, z + 0.36, 0.059, 0.075, Math.hypot(0.74, dy), oak, -Math.atan2(dy, 0.719))
    }
    for (let i = -4; i <= 4; i++) {
      if (side === 1 && Math.abs(i) < 2) continue
      const x = i * 0.354,
        z = 1.435 * side
      const h = ground(x, z)
      box(x, h + 0.064, z, 0.375, 0.28, 0.18, stone, 0, 0.065 * Math.sin(i))
      box(x, h + 0.23, z, 0.32, 0.126, 0.217, ashlar, 0, 0.084 * Math.cos(i * 6))
    }
  }
}
function castle({ profile, ground, part }: Plan, box: Box) {
  const y = Math.max(...profile),
    low = Math.min(...profile) - 0.45
  const top = 3.42
  const gold = 0xffc64d,
    crimson = 0xb51235
  const court = local(box, 0, y, 0)

  // The crimson cloth repeats the crown on the animated standard.
  function banner(wall: Box) {
    wall(0, 0, 0, 0.461, 0.96, 0.044, crimson)
    wall(0, -0.412, 0, 0.324, 0.324, 0.039, crimson, 0, Math.PI / 4)
    wall(0, 0.493, 0, 0.604, 0.046, 0.069, cap)
    wall(0, -0.049, 0.029, 0.228, 0.043, 0.017, gold)
    wall(0, 0.029, 0.029, 0.218, 0.064, 0.017, gold)
    wall(0, 0.078, 0.03, 0.078, 0.078, 0.018, gold, 0, Math.PI / 4)
    wall(0, -0.392, 0.034, 0.076, 0.076, 0.015, gold, 0, Math.PI / 4)
    for (const side of [-1, 1]) {
      wall(side * 0.204, 0, 0.027, 0.019, 0.93, 0.016, gold)
      wall(side * 0.108, 0.06, 0.031, 0.052, 0.129, 0.018, gold, 0, -side * 0.424)
      wall(side * 0.125, 0.119, 0.033, 0.048, 0.048, 0.02, gold, 0, Math.PI / 4)
    }
  }

  // Shallow eaves, overlapping slate courses and gilded lantern finials.
  function spire(roof: Box) {
    round(roof, 0, 0, 0, 1.495, 0.13, slateDark)
    round(roof, 0, 0.068, 0, 1.464, 0.042, cap)
    let base = 0.078
    for (const [width, height, paint] of [
      [1.469, 0.432, 0x224566],
      [1.016, 0.371, 0x2c5677],
      [0.691, 0.32, 0x365f83],
      [0.478, 0.275, 0x254765],
      [0.33, 0.21, 0x2b5476],
    ]) {
      round(roof, 0, base + height / 2, 0, width, height, paint, true)
      base += height
    }
    round(roof, 0, base, 0, 0.288, 0.09, cap)
    round(roof, 0, base + 0.112, 0, 0.24, 0.142, gold, true)
    round(roof, 0, base + 0.248, 0, 0.082, 0.216, cap, true)
    round(roof, 0, base + 0.356, 0, 0.113, 0.086, gold)
  }
  // Keep above a lower curtain wall, with string courses and corner quoins.
  box(0, (y + low + top) / 2, -0.33, 1.844, y + top - low, 1.79, granite)
  box(0, y + top, -0.33, 1.986, 0.167, 1.937, ashlar)
  box(0, y + top + 0.092, -0.33, 1.78, 0.04, 1.759, slateDark)
  for (let k = 0; k < 4; k++) {
    const angle = k * halfPi
    const keep = local(box, 0, y, -0.33, angle)
    const wall = local(box, 0, y, 0, angle)
    wall(0, (low - y + 1.546) / 2, 1.51, 3.051, y + 1.546 - low, 0.368, granite)
    wall(0, k === 0 ? 1.534 : 1.567, 1.51, 3.122, 0.132, 0.435, ashlar)
    if (k !== 0) for (let i = -2; i <= 2; i++) wall(0.482 * i, 1.773, 1.531, 0.264, 0.335, 0.245, stone)
    // Each face owns just its clockwise corner. Avoid coplanar top faces.
    for (let i = -1; i <= 2; i++) keep(0.429 * i, top + 0.234, 0.841, 0.237, 0.342, 0.229, stone)
    if (part.royal) {
      keep(0, 3.208, 0.91, 1.849, 0.069, 0.101, ashlar)
      for (let i = -3; i <= 3; i++) keep(0.25 * i, 3.286, 0.929, 0.11, 0.149, 0.098, stone)
      banner(local(keep, 0, 2.652, 0.925))
    }
    for (const side of [-1, 1]) {
      keep(side * 0.87, (low - y + top) / 2, 0.819, 0.182, y + top - low, 0.229, ashlar)
      keep(side * 0.42, 2.537, 0.914, 0.286, 0.647, 0.084, ashlar)
      keep(side * 0.42, 2.529, 0.967, 0.205, 0.533, 0.046, iron)
      keep(side * 0.42, 2.529, 0.998, 0.143, 0.475, 0.021, glass)
      keep(side * 0.42, 2.529, 1.017, 0.028, 0.477, 0.028, stone)
      keep(side * 0.42, 2.198, 0.951, 0.351, 0.088, 0.192, stone)
    }
    const x = k < 2 ? 1.496 : -1.496,
      z = k % 2 ? 1.496 : -1.496
    const pointed = part.royal && z < 0
    const h = pointed ? 3.362 : z < 0 ? 2.792 : 2.425
    round(box, x, (low + y + h) / 2, z, 1.102, y + h - low, granite)
    round(box, x, y + h - 0.151, z, 1.181, 0.087, ashlar)
    round(box, x, y + h, z, 1.232, 0.216, stone)
    round(box, x, y + h + 0.11, z, 0.975, 0.026, slateDark)
    const tower = local(court, x, 0, z)
    if (pointed) spire(local(tower, 0, h + 0.142, 0))
    if (part.royal) {
      round(tower, 0, h - 0.344, 0, 1.16, 0.067, ashlar)
      round(tower, 0, h + 0.092, 0, 1.27, 0.08, ashlar)
      round(tower, 0, 0.263, 0, 1.14, 0.075, stone)
      if (!pointed) {
        banner(local(tower, 0, 1.425, 0.571))
        // Golden cupolas just visible above the foreground battlements.
        round(tower, 0, h + 0.232, 0, 0.793, 0.267, 0x224566)
        round(tower, 0, h + 0.365, 0, 0.897, 0.084, slateDark)
        round(tower, 0, h + 0.448, 0, 0.844, 0.104, cap)
        round(tower, 0, h + 0.587, 0, 0.826, 0.181, gold, true)
        round(tower, 0, h + 0.764, 0, 0.523, 0.189, cap, true)
        round(tower, 0, h + 0.938, 0, 0.167, 0.234, gold, true)
      }
    }
    for (let i = 0; i < 8; i++) {
      const turret = local(box, x, y, z, (i * Math.PI) / 4)
      const loss = (k * 3 + i) % 7 === 1 ? 0.139 : 0.035 * Math.sin(10 * k + 4 * i)
      if (!pointed)
        turret(0, h + 0.251 - loss * 0.5, 0.512, 0.228, 0.329 - loss, 0.217, stone, 0, loss * 0.55)
      if (part.royal) turret(0, h - 0.216, 0.557, 0.159, 0.204, 0.112, stone, 0.388)
      if (i % 2 || (part.royal && z > 0 && i === 0)) continue
      turret(0, h - 0.623, 0.551, 0.086, 0.44, 0.035, iron)
      turret(0, h - 0.807, 0.561, 0.176, 0.044, 0.044, iron)
    }
  }
  // The gallery extends from the keep above the gate. The runner and its
  // stone borders finish flush at the king's resting height of 1.633.
  court(0, 1.548, 1.245, 1.673, 0.132, 1.598, stone)
  court(0, 1.615, 1.282, 0.742, 0.036, 1.558, crimson)
  court(0, 1.44, 2.058, 0.732, 0.338, 0.029, crimson)
  court(0, 1.302, 2.076, 0.732, 0.047, 0.019, gold)
  court(0, 1.822, 2.018, 1.729, 0.029, 0.035, cap)
  for (const side of [-1, 1]) {
    court(side * 0.607, 1.615, 1.282, 0.467, 0.036, 1.542, ashlar)
    court(side * 0.375, 1.621, 1.287, 0.028, 0.026, 1.543, gold)
    court(side * 0.638, 1.347, 1.826, 0.21, 0.296, 0.437, ashlar, -0.576)
    court(side * 0.82, 1.823, 1.647, 0.032, 0.031, 0.778, cap)
    for (let j = 1; j <= 4; j++) {
      const tall = j === 4
      round(court, side * 0.205 * j, 1.723, 2.018, tall ? 0.083 : 0.027, 0.234, iron)
      if (tall) round(court, side * 0.82, 1.861, 2.018, 0.103, 0.091, gold, true)
    }
    for (const run of [1.274, 1.628]) round(court, side * 0.82, 1.725, run, 0.039, 0.207, iron)
  }
  // Radial arch stones sit proud of the central oak gate.
  const door = ground(0, 1.65)
  box(0, (door + y + 0.757) * 0.5, 1.71, 0.878, y + 0.757 - door, 0.11, dark)
  box(0, y + 0.745, 1.707, 0.86, 0.136, 0.86, dark, halfPi, 0, 0, 1)
  box(0, y + 0.725, 1.777, 0.021, 0.892, 0.011, iron)
  for (let i = 0; i < 11; i++) {
    const a = ((i + 0.5) * Math.PI) / 11
    box(
      0.506 * Math.cos(a),
      y + 0.74 + 0.506 * Math.sin(a),
      1.731,
      0.198,
      i === 5 ? 0.186 : 0.145,
      0.212,
      i === 5 ? stone : ashlar,
      0,
      a,
    )
  }
  for (const side of [-1, 1]) {
    box(side * 0.508, (door + y + 0.743) * 0.5, 1.738, 0.177, y + 0.76 - door, 0.218, ashlar)
    for (const level of [0.314, 0.652]) box(0.254 * side, y + level, 1.794, 0.359, 0.072, 0.044, iron)
  }
  for (let i = 0; i < 3; i++) box(0, door + 0.037 + i * 0.088, 2.109 - i * 0.18, 1.11, 0.269, 0.272, ashlar)
  if (part.royal) {
    // The court faces across the channel. The eastern end descends to
    // the bridge in two shallow steps, with a darker granite kerb.
    for (let i = -3; i <= 8; i++) {
      const x = 0.356 * i
      const high = ground(x, 2.44) + 0.048
      for (let j = -2; j <= 2; j++) {
        const z = 2.45 + j * 0.249
        const h = high + 0.004 * Math.sin(i * 73 + j * 19) + (i === 8 ? 0.059 : 0)
        const base = Math.min(h - 0.16, ground(x, z) - 0.12)
        box(x, (h + base) / 2, z, 0.351, h - base, 0.244, Math.abs(j) === 2 ? granite : ashlar)
      }
    }
    // A scattering of broken granite along the verge settles the kerb.
    for (let i = 0; i < 43; i++) {
      const x = -1.39 + 3.81 * (0.5 + 0.5 * Math.sin(i * 77))
      const z = 3.14 + 0.43 * (0.5 + 0.5 * Math.cos(i * 23))
      const size = 0.044 + 0.086 * (0.5 + 0.5 * Math.sin(13 * i))
      box(
        x,
        ground(x, z) - 0.012,
        z,
        size,
        0.8 * size,
        size * 0.79,
        i % 4 ? stone : ashlar,
        0.3,
        0.18,
        i * 23,
      )
    }
  }
  // Flagstaff. Animated cloth is shared by all keeps and the headland.
  round(box, 0, y + 4.009, -0.33, 0.044, 1.452, dark)
  round(box, 0, y + 4.761, -0.33, 0.087, 0.077, cap)
}

function village({ ground }: Plan, box: Box, stage: number) {
  const houses = [
    [-1.31, 0.544, 0.556, 0.48, 0xffffff],
    [1.23, -0.932, 0.497, -0.346, 0xaecbd2],
    [-0.827, -1.51, 0.482, 0.163, 0xffbd9e],
    [1.463, 1.113, 0.468, -1.91, 0xccbea1],
    [-0.143, 1.985, 0.48, 3.02, 0xffdf96],
  ]
  for (const [x, z, s, angle, tint] of houses.slice(0, stage + 2)) {
    const heights = []
    for (const u of [-1.14, 1.14])
      for (const v of [-0.939, 0.939]) {
        heights.push(
          ground(
            x + s * (u * Math.cos(angle) + v * Math.sin(angle)),
            z + s * (v * Math.cos(angle) - u * Math.sin(angle)),
          ),
        )
      }
    const base = Math.max(...heights, ground(x, z)) + 0.067
    const depth = base - Math.min(...heights) + 0.22
    box(x, base - depth * 0.5, z, s * 2.323, depth, s * 1.896, stone, 0, 0, angle)
    cottage(box, ground, base, tint, x, z, angle, s)
  }
  const y = ground(0, 0)
  round(box, 0, y + 0.112, 0, 0.616, 0.453, stone)
  round(box, 0, y + 0.34, 0, 0.661, 0.085, ashlar)
  round(box, 0, y + 0.382, 0, 0.491, 0.016, iron)
  for (const side of [-1, 1]) {
    box(side * 0.262, y + 0.624, 0, 0.069, 0.632, 0.08, teak)
    box(0, y + 0.98, side * 0.156, 0.81, 0.071, 0.407, slate, side * 0.621)
  }
  box(0, y + 0.653, 0, 0.686, 0.078, 0.078, oak)
  box(0, y + 0.503, 0, 0.026, 0.288, 0.026, dark)
}

export function createStructures(
  scene: THREE.Scene,
  sample: Sample,
  flyStandards: (plans: Plan[]) => void,
  models: Models,
  cast: Cast,
) {
  const placed = batch(scene, false, models),
    ghost = batch(scene, true, models)
  const life = createSettlements(scene, sample, models, cast)
  let plans: Plan[] = [],
    day = 0,
    weather = 'clear'
  let decks: { p: Plan; height: (z: number) => number }[] = []
  function update(parts: Part[]) {
    plans = parts.map((part) => plan(part, sample))
    flyStandards(plans)
    decks = plans
      .filter((p) => p.part.kind === 'pier' || p.part.kind === 'bridge')
      .map((p) => ({ p, height: deckProfile(p) }))
    placed.draw(plans, true, day, weather)
    const paths = new Map(decks.map((d) => [d.p, d.height]))
    life.sites(plans.map((p) => ({ part: p.part, base: Math.max(...p.profile), deck: paths.get(p) })))
  }
  return {
    update,
    rebuild: life.rebuild,
    deckHeight(x: number, z: number) {
      for (const { p, height } of decks) {
        const dx = x - p.part.a.x,
          dz = z - p.part.a.z
        const along = dx * p.sin + dz * p.cos,
          side = dx * p.cos - dz * p.sin
        if (along >= -0.09 && along <= p.length + 0.09 && Math.abs(side) <= radiusFor(p.part.kind))
          return height(along) + 0.063
      }
      return -Infinity
    },
    updateTime(seconds: number, nextDay: number, seaLevel: number, night: number, nextWeather: string) {
      if (plans.some(({ part }) => stage(part, day, weather) !== stage(part, nextDay, nextWeather)))
        placed.draw(plans, true, nextDay, nextWeather)
      day = nextDay
      weather = nextWeather
      placed.light.value = night
      life.animate(seconds, day, seaLevel, weather)
    },
    pick: placed.pick,
    preview(part: Part | null, valid: boolean) {
      ghost.draw(part ? [plan(part, sample)] : [], valid, day, weather)
    },
  }
}
