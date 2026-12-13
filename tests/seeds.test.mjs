import assert from 'node:assert/strict'
import test from 'node:test'
import { measure, loadSeedTools } from '../engine/select-seeds.mjs'

test('random suggestions exhaust the catalogue before repeating and skip the open island', async () => {
  const { curatedSeeds, suggestSeed, seedHighlight } = await loadSeedTools()
  assert.equal(curatedSeeds.length, 64)
  assert.equal(new Set(curatedSeeds).size, curatedSeeds.length)
  assert.ok(curatedSeeds.every((s) => Number.isInteger(s) && s > 0 && s <= 999999 && s !== 2471))
  assert.equal(seedHighlight(2471), '')
  assert.equal(seedHighlight(NaN), '')
  const cycle = (current) =>
    Array.from({ length: curatedSeeds.length - Number(curatedSeeds.includes(current)) }, () =>
      suggestSeed(current),
    )
  const first = cycle(2471)
  assert.deepEqual(new Set(first), new Set(curatedSeeds))
  const current = first[0]
  const second = cycle(current)
  assert.notEqual(first.at(-1), second[0])
  assert.deepEqual(new Set(second), new Set(first.slice(1)))
  assert.notEqual(suggestSeed(current), current)
})

test('each recommended map supports villages on both banks, bridge crossings and its advertised highlight', async () => {
  const { curatedSeeds, seedHighlight } = await loadSeedTools()
  const totals = new Map()
  for (const seed of curatedSeeds) {
    const m = measure(seed)
    assert.ok(m.left >= 3 && m.right >= 3 && m.sites >= 10, seed + ' village sites')
    assert.ok(m.bridges >= 9 && m.lighthouse > 1.9, seed + ' water and lighthouse')
    assert.ok(m.west >= 0.46 && m.west <= 0.6 && m.land >= 2380, seed + ' land balance')
    assert.ok(m.peak >= 17 && m.peak < 22 && m.lowerPeak >= 12, seed + ' peaks')
    assert.ok(m.beach >= 110 && m.trees >= 290, seed + ' beaches and trees')
    const label = seedHighlight(seed)
    const matches = {
      'Broad beaches': m.beach >= 155,
      'Dense woodland': m.trees >= 385,
      'High peaks': m.peak >= 20,
      'Village sites': m.sites >= 13,
    }
    assert.ok(matches[label], seed + ' ' + label)
    totals.set(label, (totals.get(label) ?? 0) + 1)
  }
  assert.deepEqual([...totals.values()], [16, 16, 16, 16])
})
