import { residents, type Site } from './routines'
import type { Cast } from './actors'
import type { Models } from './models'
import * as THREE from 'three'
import { fishingFleet } from './lugger'
import { capacity } from './placement'
import type { Part, Point } from './structures'
type Sample = (x: number, z: number) => number
type Route = { path: Point[]; length: number }
// The navigation grid is rebuilt only when terrain or structures change.
// Each voyage starts beside a pier, or in an open-water anchorage.
function shippingRoutes(parts: Part[], seed: number, sample: Sample) {
  const n = 95,
    size = n * n
  const open = new Uint8Array(size)
  const coords = (i: number) => ({ x: (i % n) - 47, z: Math.floor(i / n) - 47 })
  const crossings = parts.filter((p) => p.kind === 'bridge' || p.kind === 'pier')
  for (let i = 0; i < size; i++) {
    const { x, z } = coords(i)
    if (sample(x, z) > -0.61) continue
    if (Math.max(sample(x - 0.77, z), sample(x + 0.77, z), sample(x, z - 0.77), sample(x, z + 0.77)) > -0.35)
      continue
    open[i] = 1
  }
  for (const { a, b } of crossings) {
    const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 2)
    for (let j = 0; j <= count; j++) {
      const x = Math.round(a.x + ((b.x - a.x) * j) / count) + 47,
        z = Math.round(a.z + ((b.z - a.z) * j) / count) + 47
      for (let r = -1; r <= 1; r++)
        for (let c = -1; c <= 1; c++) if (x + c >= 0 && x + c < n) open[x + c + (z + r) * n] = 0
    }
  }
  const ports = parts
    .filter((p) => p.kind === 'pier')
    .map((p) => p.b)
    .slice(0, 5)
  if (!ports.length) ports.push({ x: 24, z: 22 })
  const routes: Route[] = []
  for (let k = 0; k < Math.min(4, ports.length); k++) {
    const a = ports[k],
      b = ports.length > 1 ? ports[(k + 1) % ports.length] : { x: -25 + (seed % 7), z: 25 }
    let start = -1,
      best = 64
    for (let i = 0; i < size; i++)
      if (open[i]) {
        const { x, z } = coords(i)
        const d = (x - a.x) ** 2 + (z - a.z) ** 2
        if (d < best) {
          start = i
          best = d
        }
      }
    if (start < 0) continue
    const from = new Int16Array(size).fill(-1),
      queue = new Int16Array(size)
    from[start] = start
    queue[0] = start
    let length = 1,
      target = start
    best = Infinity
    for (let j = 0; j < length; j++) {
      const index = queue[j],
        { x, z } = coords(index)
      const d = (x - b.x) ** 2 + (z - b.z) ** 2
      if (d < best) {
        best = d
        target = index
      }
      for (let r = -1; r <= 1; r++)
        for (let c = -1; c <= 1; c++) {
          const next = index + r * n + c
          if (Math.abs(x + c) > 47 || !open[next] || from[next] !== -1) continue
          if (c && r && (!open[index + c] || !open[index + r * n])) continue
          from[next] = index
          queue[length++] = next
        }
    }
    const path: Point[] = []
    for (let i = target; i !== start; i = from[i]) path.push(coords(i))
    path.push(coords(start))
    if (path.length >= 4) routes.push({ path: path.reverse(), length: path.length - 1 })
  }
  return routes
}

export function createSettlements(scene: THREE.Scene, sample: Sample, models: Models, cast: Cast) {
  const fleet = fishingFleet(scene, models.lugger)
  const rotors = new THREE.InstancedMesh(
    models.sails,
    new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    capacity,
  )
  rotors.name = 'Windmill sails'
  rotors.frustumCulled = false
  rotors.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  rotors.receiveShadow = true
  scene.add(rotors)
  const pose = new THREE.Object3D()
  let sites: Site[] = [],
    routes: Route[] = []
  function rebuild(seed: number) {
    routes = shippingRoutes(
      sites.map((s) => s.part),
      seed,
      sample,
    )
  }
  function animate(t: number, day: number, sea: number, weather: string) {
    rotors.count = 0
    fleet.reset()
    sites.forEach((site, i) => {
      const {
        part: { kind, a, b },
        base,
      } = site
      if (kind === 'mill') {
        const angle = Math.atan2(b.x - a.x, b.z - a.z)
        pose.position.set(a.x + 1.195 * Math.sin(angle), base + 2.98, a.z + 1.195 * Math.cos(angle))
        pose.rotation.set(0, angle, -t * (weather === 'rain' ? 1.55 : 0.68) + 0.49 * i, 'YXZ')
        pose.updateMatrix()
        rotors.setMatrixAt(rotors.count++, pose.matrix)
      }
      residents(site, cast, sample, t, day, sea)
    })
    rotors.visible = rotors.count > 0
    if (rotors.visible) rotors.instanceMatrix.needsUpdate = true
    for (let i = 0; i < routes.length; i++) {
      const { length, path } = routes[i]
      const phase = (t * 2.25) / length + 0.21 + i * 1.4
      const pos = 0.5 * (1 - Math.cos(phase)) * length
      const index = Math.min(length - 1, Math.floor(pos)),
        a = path[index],
        b = path[index + 1]
      const x = a.x + (b.x - a.x) * (pos - index),
        z = a.z + (b.z - a.z) * (pos - index)
      if (sample(x, z) > sea - 0.11) continue
      const prev = path[Math.max(index - 1, 0)],
        next = path[Math.min(index + 2, length)]
      // Blend segment tangents and turn about as the boat slows at each port.
      const f = pos - index,
        speed = Math.sin(phase)
      const heading = Math.atan2(
        (b.x - prev.x) * (1 - f) + (next.x - a.x) * f,
        (b.z - prev.z) * (1 - f) + (next.z - a.z) * f,
      )
      const turn = THREE.MathUtils.smoothstep(-speed, -3 / length, 3 / length)
      fleet.place(x, sea, z, heading + turn * Math.PI, Math.abs(speed), 1.6 * t + i)
    }
  }
  return {
    sites(list: Site[]) {
      sites = list
    },
    rebuild,
    animate,
  }
}
