import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const {
  instance: { exports: e },
} = await WebAssembly.instantiate(readFileSync('src/terrain.wasm'), { env: { sin: Math.sin } })
const n = 321 ** 2,
  h = new Float32Array(e.memory.buffer, e.height(), n),
  p = new Float32Array(e.memory.buffer, e.paint(), n),
  trees = new Uint8Array(e.memory.buffer, e.forest(), n)
const k = n >> 1
test('reproducible island and forest', () => {
  e.generate(2471)
  const old = h.slice(),
    woods = trees.slice()
  console.log('trees', woods.filter(Boolean).length, 'peak', Math.max(...old))
  assert.ok(woods.filter(Boolean).length > 200)
  e.generate(45)
  assert.notDeepEqual(old, h)
  e.generate(2471)
  assert.deepEqual(old, h)
  assert.deepEqual(woods, trees)
})
test('raise and lower fall off towards the edge of the brush', () => {
  h.fill(1)
  e.brush(0, 0, 0, 3, 1)
  assert.ok(h[k] > h[k + 5] && h[k + 5] > 1 && h[k + 10] === 1)
  const peak = h[k]
  e.brush(1, 0, 0, 3, 1)
  assert.ok(h[k] < peak)
})
test('Smooth cuts and fills to the first picked height across a drag, then samples anew', () => {
  const step = 100 / 320
  h.fill(8)
  h[k] = 3
  h[k + 1] = 6
  h[k + 13] = -2
  const target = e.sample(step / 2, 0)
  assert.equal(target, 4.5)
  e.beginStroke()
  for (let col = 0; col <= 20; col++) e.brush(2, (col + 0.5) * step, 0, 10 * step, 1)
  e.endStroke()
  for (let col = 0; col <= 20; col++) {
    for (let row = -5; row <= 5; row++) assert.equal(h[k + col + row * 321], target)
  }
  e.beginStroke()
  e.brush(2, 32 * step, 0, 10 * step, 1)
  e.brush(2, 20 * step, 0, 10 * step, 1)
  e.endStroke()
  assert.equal(h[k + 20], 8)
})
test('Smooth feathers only the rim and holding still does not widen the flat pad', () => {
  h.fill(7)
  h[k] = 2
  e.beginStroke()
  e.brush(2, 0, 0, 3.125, 1)
  const first = h.slice()
  for (let i = 0; i < 30; i++) e.brush(2, 0, 0, 3.125, 1)
  e.endStroke()
  assert.equal(first[k + 6], 2)
  assert.ok(first[k + 8] > 2 && first[k + 8] < 7)
  assert.equal(first[k + 10], 7)
  assert.deepEqual(h, first)
})
test('standalone Smooth respects lower strength and resamples at each click', () => {
  h.fill(6)
  h[k] = 2
  e.brush(2, 0, 0, 3, 0.5)
  assert.equal(h[k], 2)
  assert.equal(h[k + 1], 4)
  e.brush(2, 0.3125, 0, 3, 1)
  assert.equal(h[k], 4)
})
test('sand preserves elevation, water removes submerged pines and erasing works', () => {
  h.fill(2)
  p.fill(0)
  trees.fill(0)
  e.brush(3, 0, 0, 3, 1)
  assert.ok(p[k] > 0.9)
  assert.equal(h[k], 2)
  p.fill(0)
  e.brush(5, 0, 0, 3, 1)
  assert.ok(trees.some(Boolean))
  e.brush(6, 0, 0, 4, 1)
  assert.ok(!trees.some(Boolean))
  e.brush(5, 0, 0, 3, 1)
  e.brush(4, 0, 0, 8, 1)
  assert.ok(h[k] < 0 && !trees.some(Boolean))
})
test('heightfield picking finds the first surface including sea', () => {
  h.fill(3)
  assert.equal(e.pick(0, 20, 0, 0, -1, 0), 17)
  h.fill(-2)
  assert.equal(e.pick(0, 20, 0, 0, -1, 0), 20)
  assert.ok(e.pick(52, 20, 0, 0, -1, 0) < 0)
})
test('stroke uses frozen ray surface, resuming live picking on release', () => {
  h.fill(1)
  e.beginStroke()
  const before = e.pick(0, 20, 19, 0, -1, -1)
  e.brush(0, 0, 0, 4, 3)
  assert.equal(e.pick(0, 20, 19, 0, -1, -1), before)
  e.endStroke()
  assert.ok(e.pick(0, 20, 19, 0, -1, -1) < before)
})
test('repeated water cuts retain shallow banks, no vertical trench', () => {
  h.fill(3)
  for (let i = 0; i < 36; i++) e.brush(4, 0, 0, 4, 1)
  assert.ok(h[k] < -1 && h[k + 7] < 0 && h[k + 9] > 0 && h[k + 12] > 2)
})
test('generated islands stay finite with clear dry lighthouse sites', () => {
  for (const seed of [1, 2, 3, 54321, 91237, 999999]) {
    e.generate(seed)
    assert.ok(h.every((v) => v >= -8 && v <= 22))
    assert.ok(e.sample(e.lightX(), e.lightZ()) > 1)
    assert.ok(!trees.some((tree, i) => tree && h[i] <= 0))
  }
})
test('the royal island is level, separated by sea and exclusive to the opening map', () => {
  e.generate(2471)
  for (let i = 0; i < 24; i++) {
    const angle = (i * Math.PI) / 12
    assert.ok(e.sample(8 + 2.7 * Math.cos(angle), 29 + 2.7 * Math.sin(angle)) > 1.8)
    assert.ok(e.sample(8 + 7.3 * Math.cos(angle), 29 + 7.3 * Math.sin(angle)) < 0)
  }
  assert.ok(e.sample(11.85, 28) > 1)
  assert.ok(e.sample(19, 19.4) > 1)
  assert.ok(e.sample(15.5, 23.5) < 0)
  e.generate(91237)
  assert.ok(e.sample(8, 29) < 0)
})
