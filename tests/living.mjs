import { chromium } from 'playwright'
import { preview } from 'vite'
import { strict as assert } from 'node:assert'
import { mkdirSync, existsSync } from 'node:fs'
const server = await preview({ preview: { port: 4292, host: '127.0.0.1', strictPort: true } })
const b = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL || (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
const log = []
p.on('pageerror', (e) => log.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') log.push(m.text().slice(-350))
})
const click = (s) => p.locator(s).click({ timeout: 2800 })
const pause = (ms) => p.waitForTimeout(ms)
const key = (s) => p.keyboard.press(s)
const shot = async (name) => {
  await pause(190)
  await p.screenshot({ path: 'test-output/' + name + '.png' })
}
const meta = async () => {
  await pause(360)
  return p.evaluate(() => JSON.parse(localStorage.getItem('tidelands.v1').split(':').slice(2).join(':')))
}
function assertCourt({ parts }) {
  const royal = parts.filter((p) => p.royal)
  assert.deepEqual(
    royal.map((p) => p.kind),
    ['castle', 'bridge'],
  )
  assert.deepEqual(royal[0].a, { x: 8, z: 29 })
  assert.deepEqual(royal[1].b, { x: 11.85, z: 28 })
}
const set = async (s, v) =>
  p.locator(s).evaluate((el, v) => {
    el.value = String(v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }, v)
mkdirSync('test-output', { recursive: true })
try {
  await p.goto('http://127.0.0.1:4292')
  await p.waitForSelector('#start-game:enabled', { timeout: 10000 })
  await shot('start')
  await p.click('#start-game', { timeout: 10000 })
  await p.waitForSelector('#new', { timeout: 6500 })
  assert.equal(await p.textContent('#season-name'), 'Summer', 'First launch starts in summer')
  await shot('living')
  await click('#weather')
  await click('#world-menu')
  await set('#hour', 23)
  await click('[data-season=winter]')
  await shot('winter')
  assertCourt(await meta())
  assert.equal((await meta()).climate.season, 'winter')
  await p.reload()
  await click('#start-game')
  assert.equal(await p.textContent('#season-name'), 'Winter', 'Continue keeps the saved season')
  await click('#new')
  await p.fill('#seed', '2471')
  await click('#island-form .primary')
  assert.equal(await p.textContent('#season-name'), 'Summer', 'New Island resets the season')
  assertCourt(await meta())
  assert.equal((await meta()).climate.season, 'summer')
  await click('#weather')
  await click('#world-menu')
  assert.equal(await p.getAttribute('[data-season=summer]', 'aria-pressed'), 'true')
  await set('#hour', 13)
  await click('#cycle')
  await pause(400)
  await click('#cycle')
  assert.ok((await meta()).climate.hour > 13)
  await set('#hour', 13)
  console.log('✓ Clock, seasons, save')
  await click('#rivers-menu')
  await click('[data-action=spring]')
  assert.equal(await p.locator('.tools [aria-pressed=true]').count(), 0)
  const summit = [944, 315]
  await p.mouse.click(...summit)
  await pause(100)
  await shot('spring')
  await p.mouse.click(...summit)
  assert.match(await p.textContent('#toast'), /farther from the existing spring/)
  assert.ok(
    await p.evaluate(() => {
      const hint = document.querySelector('.placement').getBoundingClientRect()
      const note = document.querySelector('#toast').getBoundingClientRect()
      return (
        hint.bottom < note.top &&
        note.bottom < innerHeight &&
        note.left >= document.querySelector('.tools').getBoundingClientRect().right
      )
    }),
    'Spring errors must clear the placement instructions and left tools',
  )
  const springs = (await meta()).springs
  assert.equal(springs.length, 2)
  await key('Escape')
  assert.equal(await p.locator('.tools [aria-pressed=true]').count(), 1)
  await p.reload()
  await p.waitForSelector('#start-game:enabled')
  assert.match(await p.textContent('#start-game'), /Continue/)
  await key('Enter')
  await p.waitForSelector('#weather')
  await click('#weather')
  assert.deepEqual((await meta()).springs, springs)
  console.log('✓ Springs persist')
  const binary = () => p.evaluate(() => localStorage.getItem('tidelands.v1').split(':')[1])
  const original = await binary()
  await click('#rivers-menu')
  await click('#erode')
  await pause(420)
  assert.ok(original !== (await binary()))
  await key('Control+z')
  await pause(400)
  assert.ok(original === (await binary()))
  await set('#sea', 1.2)
  await click('#tides')
  await shot('tides')
  assert.equal((await meta()).climate.tides, true)
  await set('#sea', 0)
  await click('#tides')
  await click('[data-action=remove]')
  await p.mouse.click(...summit)
  await key('Escape')
  assert.equal((await meta()).springs.length, 1)
  console.log('✓ Erosion, undo, tide controls, remove spring')
  for (const kind of ['village', 'farm', 'castle', 'mill', 'road']) {
    await key('7')
    await click('[data-part=' + kind + ']')
    await p.mouse.move(1052, 513)
    await p.mouse.down()
    if (kind === 'road') await p.mouse.move(1147, 523, { steps: 6 })
    await p.mouse.up()
    await p.mouse.move(1400, 740)
    const after = await meta()
    assert.equal(after.parts.at(-1).kind, kind, await p.textContent('#toast'))
    await shot('new-' + kind)
    await key('Control+z')
    assert.equal((await meta()).parts.length, after.parts.length - 1)
  }
  console.log('✓ Five advanced construction types')
  await key('1')
  await click('#weather')
  await click('#world-menu')
  for (let i = 0; i < 3; i++) await click('#next-day')
  assert.equal((await meta()).climate.day, 3)
  assert.ok((await binary()) !== original)
  await key('Escape')
  await shot('grown')
  await click('#audio')
  await pause(200)
  assert.equal(await p.getAttribute('#audio', 'aria-pressed'), 'true')
  await click('#audio')
  assert.equal(await p.getAttribute('#audio', 'aria-pressed'), 'false')
  console.log('✓ Forest regrowth, settlement clock and sound switch')
  const grown = await binary()
  await p.reload()
  await click('#start-game')
  await click('#weather')
  await click('[data-weather=rain]')
  assert.equal((await meta()).climate.day, 3)
  assert.ok(grown === (await binary()), 'regrowth should survive refresh unmodified')
  await p.evaluate(() => {
    const [seed, field, ...extra] = localStorage.getItem('tidelands.v1').split(':')
    const { parts, weather } = JSON.parse(extra.join(':'))
    localStorage.setItem('tidelands.v1', [seed, field, JSON.stringify({ parts, weather })].join(':'))
  })
  await p.reload()
  await click('#start-game')
  await click('#weather')
  await click('[data-weather=clear]')
  assert.equal((await meta()).climate.day, 0)
  assert.ok(grown === (await binary()), 'legacy save changed')
  console.log('✓ Regrowth survives restart and older saves load')
  assert.deepEqual(log, [])
} finally {
  if (log.length) console.log(log.slice(0, 3))
  await b.close()
  server.httpServer.close()
}
