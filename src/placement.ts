import type { Point, Part } from './structures'
import type { World } from './world'

export const capacity = 80
const length = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const radii = {
  bridge: 0.69,
  pier: 0.88,
  cabin: 1.4,
  road: 0.53,
  farm: 2.05,
  mill: 1.6,
  village: 3.25,
  castle: 2.7,
}
type Kind = Part['kind']
export const radiusFor = (kind: Kind) => radii[kind]
export const isSpan = (kind: Kind) => kind === 'bridge' || kind === 'pier' || kind === 'road'

export function distanceTo(part: Part, p: Point) {
  const { a, b, kind } = part
  if (!isSpan(kind)) return length(a, p)
  const dx = b.x - a.x,
    dz = b.z - a.z
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t)
}
// Keep tall buildings clear of the flag's full sweep. Older overlapping
// saves keep their buildings and simply omit the cloth.
export function underStandard(part: Part, x: number, z: number) {
  if (isSpan(part.kind) || part.kind === 'farm') return false
  const nearest = Math.max(x + 1.65, Math.min(x + 4.34, part.a.x))
  return Math.hypot(part.a.x - nearest, part.a.z - z - 0.53) < radiusFor(part.kind) + 0.33
}
function partShoreValid({ shore }: Part) {
  return shore === undefined || (Number.isFinite(shore) && Math.abs(shore) <= 2.37)
}
export function isPart(value: unknown): value is Part {
  if (!value || typeof value !== 'object') return false
  const { a, b, kind, born, royal } = value as Part
  const valid = (p: Point) =>
    !!p && Number.isFinite(p.x) && Number.isFinite(p.z) && Math.max(Math.abs(p.x), Math.abs(p.z)) <= 49.1
  return (
    valid(a) &&
    valid(b) &&
    typeof kind === 'string' &&
    Object.hasOwn(radii, kind) &&
    partShoreValid(value as Part) &&
    (royal === undefined || (royal === true && (kind === 'bridge' || kind === 'castle'))) &&
    (born === undefined || Number.isFinite(born)) &&
    (!isSpan(kind) || (length(a, b) >= 2 && length(a, b) <= 28))
  )
}

export function siteError(world: World, part: Part, checkOverlap = true): string {
  const { a, b, kind } = part
  const { sample, lightX, lightZ } = world.e
  if (checkOverlap && world.parts.length >= capacity) return 'Remove a structure to make room.'
  const span = isSpan(kind),
    radius = radiusFor(kind)
  const dist = span ? length(a, b) : 0
  const start = sample(a.x, a.z),
    end = sample(b.x, b.z)
  // Store the waterline at construction. Ordinary tides never invalidate a building.
  const datum = part.shore ?? 0
  if (start < datum + 0.05)
    return span
      ? 'Start on dry land.'
      : 'Choose dry land for your ' + (kind === 'cabin' ? 'cottage' : kind) + '.'
  if (span) {
    if (dist < 2) return 'Drag at least 2 m to set both ends.'
    if (dist > 28) return 'Choose a shorter span, up to 28 m.'
    if (kind === 'pier' && end >= datum) return 'Drag from the shore into the water.'
    if (kind === 'bridge' && end < datum + 0.05) return 'End the bridge on the opposite bank.'
  } else {
    const tolerance = kind === 'castle' || kind === 'village' ? 1.8 : 1.03
    for (const r of [radius * 0.5, radius * 0.93])
      for (let i = 0; i < 16; i++) {
        const y = sample(a.x + r * Math.cos((i * Math.PI) / 8), a.z + r * Math.sin((i * Math.PI) / 8))
        if (y < datum + 0.01 || Math.abs(start - y) > tolerance) return 'Choose a flatter site on land.'
      }
  }
  if (distanceTo(part, { x: lightX(), z: lightZ() }) < radius + 1.95) return 'Leave room for the lighthouse.'
  if (checkOverlap && underStandard(part, lightX(), lightZ())) return 'Leave room for the royal banner.'
  let water = false,
    previous = start
  const steps = Math.max(1, Math.ceil(dist / 0.35))
  for (let i = 0; i <= steps; i++) {
    const t = span ? i / steps : 0
    const x = a.x + (b.x - a.x) * t,
      z = a.z + (b.z - a.z) * t
    const y = sample(x, z)
    if (y < datum) water = true
    if (kind === 'road') {
      if (y < datum + 0.03) return 'Roads need dry ground. Use a bridge over water.'
      if (Math.abs(y - previous) > 0.49) return 'This road is too steep. Smooth the slope first.'
      previous = y
    } else if (span && y > Math.max(start, kind === 'pier' ? 0 : end) + 1.1)
      return 'A ridge blocks this span.'
    if (
      checkOverlap &&
      world.parts.some((p) => {
        if (p.kind === 'road' && kind === 'road') return false
        const clearance = kind === 'road' || p.kind === 'road' ? -0.62 : 0
        return distanceTo(p, { x, z }) < radiusFor(p.kind) + radius + clearance
      })
    )
      return 'Leave more space between structures.'
  }
  if (kind === 'bridge' && !water) return 'Drag across the water to the other bank.'
  return ''
}

export function maintainSites(world: World) {
  const old = world.parts
  const parts = old.filter((p) => !siteError(world, p, false))
  if (parts.length !== old.length) world.parts = parts
  // Reserve the occupied area so trunks never pierce the decks or roofs.
  for (const { a, b, kind } of parts) {
    const steps = isSpan(kind) ? Math.ceil(length(a, b) / 0.55) : 0
    for (let i = 0; i <= steps; i++) {
      const t = steps ? i / steps : 0
      world.e.brush(6, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, radiusFor(kind) + 0.55, 1)
    }
  }
  return old.length - parts.length
}
