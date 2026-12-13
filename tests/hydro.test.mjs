import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const {
  instance: { exports: e },
} = await WebAssembly.instantiate(readFileSync('src/terrain.wasm'), { env: { sin: Math.sin } })
const N = 321,
  total = N * N,
  center = total >> 1
const ground = new Float32Array(e.memory.buffer, e.height(), total)
function basin() {
  ground.fill(-2)
  for (let z = -15; z <= 15; z++)
    for (let x = -15; x <= 15; x++) {
      const radius = Math.max(Math.abs(x), Math.abs(z))
      ground[center + z * N + x] = radius <= 7 ? 1 : radius === 8 ? 5 : 3
    }
  ground[center + 8] = 4
}
test('spring fills a basin only to the lowest saddle then reroutes on breach', () => {
  basin()
  e.hydroBegin()
  const water = new Float32Array(e.memory.buffer, e.hydroSurface(), total)
  assert.ok(e.hydroTrace(0, 0) > 0)
  assert.equal(water[center], 4)
  assert.equal(water[center + 4 * N], 4)
  ground[center + 8] = 0.5
  for (let x = 9; x <= 15; x++) ground[center + x] = 0.4
  e.hydroBegin()
  e.hydroTrace(0, 0)
  assert.ok(water[center] < 1.3)
  assert.ok(water[center + 4 * N] < 1)
})
test('terrain flows downhill and erosion only changes streambeds', () => {
  e.generate(2471)
  const original = ground.slice()
  e.hydroBegin()
  const count = e.hydroTrace(-16, -7)
  assert.ok(count > 5 && count < total)
  assert.deepEqual(original, ground)
  const path = new Int32Array(e.memory.buffer, e.hydroPath(), count)
  const water = new Float32Array(e.memory.buffer, e.hydroSurface(), total)
  assert.ok(ground[path.at(-1)] < 0)
  assert.ok(path.every((i) => water[i] >= ground[i]))
  e.hydroErode()
  assert.ok(ground.some((y, i) => y < original[i]))
  assert.ok(ground.every((y, i) => y <= original[i] && (y === original[i] || water[i] >= original[i])))
})
test('submerged source rejected and flat slopes terminate', () => {
  ground.fill(-1)
  e.hydroBegin()
  assert.equal(e.hydroTrace(0, 0), 0)
  ground.fill(2)
  e.hydroBegin()
  const n = e.hydroTrace(0, 0)
  assert.ok(n > 0 && n <= N)
})
test('picking tracks high and low tides without mutating height data', () => {
  ground.fill(-0.5)
  e.setSea(0.75)
  assert.equal(e.pick(0, 10, 0, 0, -1, 0), 9.25)
  e.setSea(-0.8)
  assert.equal(e.pick(0, 10, 0, 0, -1, 0), 10.5)
  e.setSea(0)
  assert.equal(e.pick(0, 10, 0, 0, -1, 0), 10)
})
test('Water carves below the current low tide', () => {
  ground.fill(1)
  e.setSea(-2)
  e.brush(4, 0, 0, 3.5, 0.65)
  assert.ok(ground[center] < -2)
  e.setSea(0)
})
