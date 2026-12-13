import wasm from './terrain.wasm?url'
import type { Part, Point } from './structures'
import type { Weather } from './weather'
import { capacity, isPart } from './placement'

export const N = 321
const count = N * N
const storageKey = 'tidelands.v1'
type Engine = {
  memory: WebAssembly.Memory
  setSea(value: number): void
  beginStroke(): void
  endStroke(): void
  height(): number
  paint(): number
  forest(): number
  generate(seed: number): void
  lightX(): number
  lightZ(): number
  brush(tool: number, x: number, z: number, r: number, strength: number): void
  sample(x: number, z: number): number
  pick(x: number, y: number, z: number, dx: number, dy: number, dz: number): number
}
export type Snapshot = { data: Uint8Array; parts: Part[]; springs: Point[] }
export const seasons = ['spring', 'summer', 'autumn', 'winter'] as const
export type Season = (typeof seasons)[number]
export const initialClimate = () => ({
  hour: 13,
  day: 0,
  season: 'summer' as Season,
  tides: false,
  sea: 0,
  growth: true,
})
function validateClimate(value: unknown) {
  const defaults = initialClimate()
  if (!value || typeof value !== 'object') return defaults
  const c = value as typeof defaults
  if (
    !seasons.includes(c.season) ||
    !Number.isFinite(c.hour) ||
    c.hour < 0 ||
    c.hour >= 24 ||
    !Number.isSafeInteger(c.day) ||
    c.day < 0 ||
    c.day > 1e7 ||
    !Number.isFinite(c.sea) ||
    Math.abs(c.sea) > 2 ||
    typeof c.tides !== 'boolean' ||
    typeof c.growth !== 'boolean'
  )
    return defaults
  return { hour: c.hour, day: c.day, season: c.season, tides: c.tides, sea: c.sea, growth: c.growth }
}
function encode(data: Uint8Array) {
  if ('toBase64' in data && typeof data.toBase64 === 'function') return data.toBase64()
  let binary = ''
  for (let i = 0; i < data.length; i += 16384) binary += String.fromCharCode(...data.subarray(i, i + 16384))
  return btoa(binary)
}

// Continue and the saved-islands library share the same validation boundary.
function decodeIsland(stored: string) {
  if (typeof stored !== 'string' || stored.length > count * 12 + 100_000) throw Error('Invalid save size')
  const [s, base64, ...extra] = stored.split(':')
  const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  if (
    !/^[1-9]\d{0,5}$/.test(s) ||
    data.length !== count * 9 ||
    !new Float32Array(data.buffer, 0, count).every((v) => v >= -8.01 && v <= 24.01) ||
    !new Float32Array(data.buffer, count * 4, count).every((v) => v >= 0 && v <= 1)
  )
    throw Error('Invalid island')
  const meta = extra.length ? JSON.parse(extra.join(':')) : { parts: [], weather: 'clear' }
  if (
    !Array.isArray(meta.parts) ||
    meta.parts.length > capacity ||
    !meta.parts.every(isPart) ||
    !['clear', 'golden', 'mist', 'rain'].includes(meta.weather)
  )
    throw Error('Invalid scenery')
  const springs: Point[] = Array.isArray(meta.springs)
    ? meta.springs
        .filter(
          (p: Point) =>
            p && Number.isFinite(p.x) && Number.isFinite(p.z) && Math.max(Math.abs(p.x), Math.abs(p.z)) < 49,
        )
        .slice(0, 12)
    : []
  return {
    seed: Number(s),
    data,
    parts: meta.parts as Part[],
    springs,
    weather: meta.weather as Weather,
    climate: validateClimate(meta.climate),
  }
}

export async function createWorld() {
  const bytes = await (await fetch(wasm)).arrayBuffer()
  const imports = { env: { sin: Math.sin } }
  const result = await WebAssembly.instantiate(bytes, imports)
  let previewEngine: Engine | undefined
  const e = result.instance.exports as unknown as Engine
  const h = new Float32Array(e.memory.buffer, e.height(), count)
  const sand = new Float32Array(e.memory.buffer, e.paint(), count)
  const trees = new Uint8Array(e.memory.buffer, e.forest(), count)
  const hb = new Uint8Array(h.buffer, h.byteOffset, h.byteLength)
  const pb = new Uint8Array(sand.buffer, sand.byteOffset, sand.byteLength)
  let seed = 2471
  const undo: Snapshot[] = [],
    redo: Snapshot[] = []
  let parts: Part[] = []
  let lastSave: string | null = null
  let recovering = false
  const world = {
    e,
    h,
    trees,
    sand,
    warning: '',
    hasSave: false,
    climate: initialClimate(),
    springs: [] as Point[],
    weather: 'clear' as Weather,
    snapshot,
    restore,
    save,
    openCopy,
    preview(s: number) {
      // Separate memory keeps seed previews out of the editor and its undo stack.
      previewEngine ??= new WebAssembly.Instance(result.module, imports).exports as unknown as Engine
      previewEngine.generate(s)
      return new Float32Array(previewEngine.memory.buffer, previewEngine.height(), count)
    },
    commit,
    travel,
    generate,
    get seed() {
      return seed
    },
    get canUndo() {
      return !!undo.length
    },
    get canRedo() {
      return !!redo.length
    },
    get parts() {
      return parts
    },
    set parts(value: Part[]) {
      parts = value
    },
  }
  // Structure lists are replaced immutably and shared across snapshots.
  function snapshot(): Snapshot {
    const data = new Uint8Array(count * 9)
    data.set(hb)
    data.set(pb, 4 * count)
    data.set(trees, 8 * count)
    return { data, parts, springs: world.springs }
  }
  function restore(state: Snapshot) {
    const { data } = state
    hb.set(data.subarray(0, 4 * count))
    pb.set(data.subarray(4 * count, 8 * count))
    trees.set(data.subarray(8 * count))
    parts = state.parts
    world.springs = state.springs
  }
  function save() {
    if (recovering) return 'recovery'
    const binary = encode(snapshot().data)
    const meta = JSON.stringify({
      parts,
      weather: world.weather,
      springs: world.springs,
      climate: world.climate,
    })
    const record = seed + ':' + binary + ':' + meta
    return write(record) ? { record } : 'conflict'
  }
  function write(next: string) {
    // Check the complete previous record, including edits made to the same seed.
    if (localStorage.getItem(storageKey) !== lastSave) return false
    localStorage.setItem(storageKey, next)
    lastSave = next
    return true
  }
  function load(island: ReturnType<typeof decodeIsland>) {
    generate(island.seed)
    // The time and tide controls retain a reference to this object.
    Object.assign(world.climate, island.climate)
    world.weather = island.weather
    restore(island)
  }
  function openCopy(record: string) {
    // Decode first. A bad copy, full disk or stale tab must leave the live world intact.
    const island = decodeIsland(record)
    if (!write(record)) return false
    load(island)
    return true
  }
  function changed(data: Uint8Array) {
    for (let i = 0; i < count; i++) {
      if (trees[i] !== data[8 * count + i]) return true
    }
    const old = new Float32Array(data.buffer, 0, count * 2)
    for (let i = 0; i < count; i++) {
      if (h[i] !== old[i] || sand[i] !== old[count + i]) return true
    }
    return false
  }
  function commit(before: Snapshot) {
    if (parts === before.parts && world.springs === before.springs && !changed(before.data)) return false
    undo.push(before)
    if (undo.length > 32) undo.shift()
    redo.length = 0
    return true
  }
  function travel(forward: boolean) {
    const state = (forward ? redo : undo).pop()
    if (!state) return false
    const destination = forward ? undo : redo
    destination.push(snapshot())
    restore(state)
    return true
  }
  function generate(s: number) {
    recovering = false
    seed = s
    e.generate(seed)
    parts = seed === 2471 ? [{ kind: 'bridge', a: { x: -1.3, z: 2.5 }, b: { x: 8.8, z: 0.4 } }] : []
    world.climate.day = 0
    world.climate.season = initialClimate().season
    world.springs = seed === 2471 ? [{ x: -18.5, z: -4.5 }] : []
    if (seed === 2471)
      parts.push(
        { kind: 'castle', a: { x: 8, z: 29 }, b: { x: 8.81, z: 29.59 }, royal: true },
        { kind: 'bridge', a: { x: 19, z: 19.4 }, b: { x: 11.85, z: 28 }, royal: true },
        { kind: 'mill', a: { x: -16, z: 13.5 }, b: { x: -16.3, z: 14.5 }, born: 0 },
        { kind: 'village', a: { x: -28, z: 8 }, b: { x: -27.8, z: 9 }, born: 0 },
      )
    undo.length = redo.length = 0
  }
  generate(seed)
  try {
    const stored = localStorage.getItem(storageKey)
    lastSave = stored
    if (stored !== null) {
      load(decodeIsland(stored))
      world.hasSave = true
    }
  } catch {
    recovering = lastSave !== null
    world.warning = recovering
      ? 'Unreadable save kept. Choose New island to replace it and enable saving.'
      : 'Local save unavailable. Opened the default island.'
  }
  return world
}
export type World = Awaited<ReturnType<typeof createWorld>>
