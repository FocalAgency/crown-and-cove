import { MathUtils } from 'three'
import type { Cast, Citizen } from './actors'
import type { Part } from './structures'

export type Site = { part: Part; base: number; deck?: (distance: number) => number }
type Ground = (x: number, z: number) => number
const { PI, sin, cos } = Math
const duties: Citizen[] = ['fisher', 'merchant', 'farmer', 'baker', 'merchant', 'fisher']

// Travel a length, stop to work at the ends, turn, and retrace the same
// ground. Phase is in metres so long patrols never speed up the gait.
function journey(seconds: number, length: number, speed: number, pause: number) {
  const interval = length / speed + pause
  const local = seconds % interval
  const returning = Math.floor(seconds / interval) % 2 === 1
  const moved = Math.min(length, local * speed)
  const waiting = local - length / speed
  const turn = MathUtils.smoothstep(waiting, pause * 0.54, pause)
  return {
    distance: returning ? length - moved : moved,
    heading: (Number(returning) + turn) * PI,
    walk: MathUtils.smoothstep(local, 0, 0.26) * (1 - MathUtils.smoothstep(waiting, -0.29, 0)),
    step: (moved * PI) / 0.291,
    rest: MathUtils.smoothstep(waiting, 0, 0.42) * (1 - turn),
  }
}

export function residents(site: Site, cast: Cast, sample: Ground, time: number, day: number, sea: number) {
  const { part, base, deck } = site
  const { a, b, kind } = part
  const yaw = Math.atan2(b.x - a.x, b.z - a.z),
    s = sin(yaw),
    c = cos(yaw)
  const seed = Math.abs(17.1 * a.x + 13.7 * a.z) % 13
  const t = time + seed
  function local(
    role: Citizen,
    x: number,
    z: number,
    facing: number,
    step: number,
    walk: number,
    wave = 0,
    bow = 0,
    height?: number,
    scale = 0.79,
  ) {
    const u = a.x + c * x + s * z,
      v = a.z - s * x + c * z
    const y = height ?? sample(u, v)
    if (y < sea + 0.028) return
    cast.person(role, u, y + 0.006, v, facing + yaw, scale, t, step, walk, wave, bow)
  }

  if (kind === 'castle') {
    const greeting = MathUtils.smoothstep(sin(t * 0.67), 0.45, 0.92)
    local('king', 0, 1.52, 0.24 * sin(t * 0.55), 0, 0, greeting, 0, base + 1.633, 0.9)
    // Alternate who stands at attention and who walks the approach.
    for (const side of [-1, 1]) {
      const shift = (time + (side < 0 ? 6 : 0)) % 24
      const distance = part.royal ? 0.68 : 1.22
      const leg = journey(shift, distance, 0.46, 12 - distance / 0.46)
      const floor = part.royal
        ? sample(a.x + c * side * 0.712 + s * 2.44, a.z - s * side * 0.712 + c * 2.44) + 0.048
        : undefined
      local('guard', side * 0.78, 2.14 + leg.distance, leg.heading, leg.step, leg.walk, 0, 0, floor, 0.83)
    }
    return
  }
  if (kind === 'bridge') {
    if (!part.royal || !deck) return
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    for (const side of [-1, 1]) {
      const patrol = journey(time + (side < 0 ? 4.6 : 0), length - 0.94, 0.72, 2.4)
      const z = 0.47 + patrol.distance
      local('guard', side * 0.245, z, patrol.heading, patrol.step, patrol.walk, 0, 0, deck(z) + 0.063, 0.82)
    }
    return
  }
  if (kind === 'pier' || kind === 'road') {
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    const trip = journey(t, length - 0.7, 0.62, kind === 'pier' ? 4 : 1.1)
    const z = trip.distance + 0.35
    local(
      kind === 'pier' ? 'fisher' : 'merchant',
      0,
      z,
      trip.heading,
      trip.step,
      trip.walk,
      0,
      0.65 * trip.rest,
      (deck ? deck(z) : sample(a.x + s * z, a.z + c * z)) + 0.063,
    )
    return
  }
  if (kind === 'farm' || kind === 'mill' || kind === 'cabin') {
    const work = journey(t, 1.84, 0.49, 3)
    const field = kind === 'farm',
      x = work.distance - 0.92
    const job = field ? 'farmer' : kind === 'mill' ? 'baker' : 'merchant'
    const task = work.rest * (0.62 + 0.35 * sin(t * 4))
    local(
      job,
      x,
      field ? 1.84 : 1.71,
      PI * 0.5 + work.heading + work.rest * PI * 0.42,
      work.step,
      work.walk,
      field ? 0 : task,
      field ? task : 0,
    )
    return
  }
  // Villagers make their rounds between homes and pause for greetings.
  const count = Math.max(3, Math.min(6, 3 + Math.floor(day - (part.born ?? 0))))
  for (let i = 0; i < count; i++) {
    const phase = t * 0.218 + i * 0.26
    const theta = phase - 0.88 * sin(phase) + (i * 2 * PI) / count
    const speed = 1 - 0.88 * cos(phase)
    const walk = Math.min(1, speed * 1.45)
    const pause = 1 - MathUtils.smoothstep(speed, 0.12, 0.4)
    const facing = theta + PI * 0.5 + pause * 1.35
    local(
      duties[i],
      2.96 * sin(theta),
      2.96 * cos(theta),
      facing,
      theta * 32,
      walk,
      pause * (0.65 + 0.3 * sin(t * 3)),
      0,
      undefined,
      0.72 + 0.035 * (i % 3),
    )
  }
}
