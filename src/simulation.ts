import type { World } from './world'
import { N } from './world'

export function seaLevel({ climate: c }: World) {
  return c.sea + (c.tides ? 0.36 * Math.sin(((c.hour - 1) * Math.PI) / 6) : 0)
}

// A new generation is capped and spaced, independent of frame rate and play speed.
export function growForest(world: World, wet: (x: number, z: number) => number) {
  const { h, trees, sand, climate, e } = world
  if (!climate.growth) return
  let state = (world.seed + climate.day * 7103) >>> 0
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const parents: number[] = []
  for (let i = 0; i < trees.length; i++) {
    if (!trees[i]) continue
    if (trees[i] <= 3) {
      trees[i]++
      continue
    }
    parents.push(i)
  }
  if (!parents.length || climate.season === 'winter') return
  const limit = climate.season === 'spring' || world.weather === 'rain' ? 22 : 12
  let added = 0
  for (let j = 0; j < 120 && added < limit; j++) {
    const source = parents[Math.floor(random() * parents.length)]
    const angle = random() * Math.PI * 2,
      distance = 4 + 7 * random()
    const col = (source % N) + Math.round(Math.cos(angle) * distance)
    const row = Math.floor(source / N) + Math.round(Math.sin(angle) * distance)
    if (Math.min(col, row) < 4 || Math.max(col, row) > N - 5) continue
    const k = row * N + col,
      x = col * 0.3125 - 50,
      z = row * 0.3125 - 50
    if (
      h[k] < Math.max(0.9, seaLevel(world) + 0.5) ||
      h[k] > 6 ||
      sand[k] > 0.1 ||
      wet(x, z) > h[k] ||
      Math.hypot(x - e.lightX(), z - e.lightZ()) < 3 ||
      Math.hypot(h[k - 1] - h[k + 1], h[k - N] - h[k + N]) > 0.37
    )
      continue
    let open = true
    for (let r = -3; r <= 3; r++) for (let c = -3; c <= 3; c++) if (trees[k + r * N + c]) open = false
    if (open) {
      trees[k] = 1
      added++
    }
  }
}
