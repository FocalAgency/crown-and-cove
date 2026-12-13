// Offline only. Run node engine/select-seeds.mjs after a generator change.
// The browser only needs the short lists of seed numbers printed at the end.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

// Both modules have only type imports. Keep the Node 22.12 test runner flag-free.
async function loadSource(file) {
  const source = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  })
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))
}
export const loadSeedTools = () => loadSource('seeds.ts')
const { siteError } = await loadSource('placement.ts')
const {
  instance: { exports: e },
} = await WebAssembly.instantiate(readFileSync(new URL('../src/terrain.wasm', import.meta.url)), {
  env: { sin: Math.sin },
})
const N = 321,
  step = 100 / (N - 1)
const heights = new Float32Array(e.memory.buffer, e.height(), N * N)
const forest = new Uint8Array(e.memory.buffer, e.forest(), N * N)
const world = { e, parts: [] }

export function measure(seed) {
  e.generate(seed)
  let land = 0,
    west = 0,
    beach = 0,
    trees = 0,
    westPeak = 0,
    eastPeak = 0
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i]
    if (forest[i]) trees++
    if (h <= 0) continue
    land++
    if (i % N < (N - 1) / 2) {
      west++
      westPeak = Math.max(westPeak, h)
    } else eastPeak = Math.max(eastPeak, h)
    // Approximate gently sloping exposed sand below the shader's grass line.
    if (
      h > 0.04 &&
      h < 0.72 &&
      Math.hypot(heights[i + 1] - heights[i - 1], heights[i + N] - heights[i - N]) < 2 * step * 0.38
    )
      beach++
  }
  // A village has a 3.25 m radius. Seven metres keeps these plots independent.
  let left = 0,
    right = 0,
    bridges = 0
  for (let x = -31.5; x < 34; x += 7) {
    for (let z = -21; z <= 21; z += 7) {
      const a = { x, z }
      if (!siteError(world, { kind: 'village', a, b: a })) {
        if (x < 0) left++
        else right++
      }
    }
  }
  for (let z = -10; z <= 14; z += 2) {
    if (!siteError(world, { kind: 'bridge', a: { x: -10, z }, b: { x: 11, z } })) bridges++
  }
  return {
    seed,
    land: land * step * step,
    west: west / land,
    beach: beach * step * step,
    trees,
    left,
    right,
    sites: left + right,
    bridges,
    lighthouse: e.sample(e.lightX(), e.lightZ()),
    peak: Math.max(westPeak, eastPeak),
    lowerPeak: Math.min(westPeak, eastPeak),
  }
}

function report(maps) {
  const average = (key) => +(maps.reduce((total, m) => total + m[key], 0) / maps.length).toFixed(2)
  console.log(
    maps.length,
    'maps',
    Object.fromEntries(['sites', 'beach', 'trees', 'peak', 'bridges'].map((key) => [key, average(key)])),
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Evenly spread deterministic candidates over the editable seed range.
  const sample = Array.from({ length: 2048 }, (_, i) => measure(((i * 618031) % 999999) + 1))
  report(sample)
  const candidates = sample.filter(
    (m) =>
      m.seed !== 2471 &&
      m.left >= 3 &&
      m.right >= 3 &&
      m.sites >= 10 &&
      m.bridges >= 9 &&
      m.lighthouse > 1.9 &&
      m.west >= 0.46 &&
      m.west <= 0.6 &&
      m.land >= 2380 &&
      m.peak >= 17 &&
      m.peak < 22 &&
      m.lowerPeak >= 12 &&
      m.beach >= 110 &&
      m.trees >= 290,
  )
  report(candidates)
  const selected = new Set()
  for (const [name, key] of Object.entries({
    'Village sites': 'sites',
    'Dense woodland': 'trees',
    'Broad beaches': 'beach',
    'High peaks': 'peak',
  })) {
    const group = candidates
      .filter((m) => !selected.has(m))
      .sort((a, b) => b[key] - a[key] || a.seed - b.seed)
      .slice(0, 16)
    if (group.length !== 16) throw Error('Insufficient suitable islands')
    console.log(name, group.map((m) => m.seed).join(', '), 'min', group.at(-1)[key])
    for (const m of group) selected.add(m)
  }
  report([...selected])
}
