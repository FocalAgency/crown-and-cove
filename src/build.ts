import { seaLevel } from './simulation'
import { distanceTo, siteError, isSpan, radiusFor } from './placement'
import type { Part, Point } from './structures'
import type { World } from './world'
import type { createView } from './view'
import type { setupUI } from './ui'

export function createBuilder(
  world: World,
  view: ReturnType<typeof createView>,
  ui: ReturnType<typeof setupUI>,
) {
  let origin: Point | null = null
  function selected(hit: Point) {
    const i = view.pickPart()
    return i >= 0 ? i : world.parts.findIndex((p) => distanceTo(p, hit) < Math.max(1, radiusFor(p.kind)))
  }
  function proposal(b: Point): Part | null {
    const kind = ui.part
    if (kind === 'remove' || (!origin && isSpan(kind))) return null
    return {
      kind,
      a: origin ?? b,
      b,
      shore: seaLevel(world),
      born: world.climate.day + world.climate.hour / 24,
    }
  }
  function preview(hit: Point | null) {
    const remove = ui.part === 'remove'
    const part = hit ? (remove ? (world.parts[selected(hit)] ?? null) : proposal(hit)) : null
    const valid = part
      ? !remove && !siteError(world, part)
      : !!hit && world.e.sample(hit.x, hit.z) > seaLevel(world) + 0.05 && !remove
    view.structures.preview(part, valid)
    if (hit) view.cursor.set(hit.x, hit.z, part ? radiusFor(part.kind) : 0.7)
    if (valid) view.ink.set(0.51, 1, 0.83)
    else view.ink.set(1, 0.38, 0.26)
  }
  function place(hit: Point | null) {
    if (!hit || !origin) return false
    if (ui.part === 'remove') {
      const index = selected(hit)
      if (index < 0) {
        ui.notify('Select a structure to remove.')
        return false
      }
      world.parts = world.parts.filter((_, i) => i !== index)
    } else {
      const part = proposal(hit)!
      const error = siteError(world, part)
      if (error) {
        ui.notify(error)
        return false
      }
      world.parts = [...world.parts, part]
    }
    return true
  }
  return {
    preview,
    place,
    begin(hit: Point | null) {
      origin = hit
    },
    clear() {
      origin = null
      view.structures.preview(null, false)
    },
  }
}
