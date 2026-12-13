import { PNG } from 'pngjs'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { strict as assert } from 'node:assert'
import { existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const server = await preview({ preview: { port: 4281, host: '127.0.0.1', strictPort: true } })
const channel =
  process.env.CHROME_CHANNEL || (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined)
const browser = await chromium.launch({ channel, args: ['--enable-unsafe-swiftshader'] })
const dir = 'test-output'
mkdirSync(dir, { recursive: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error' || /context lost/i.test(m.text())) errors.push(m.text())
})
page.on('pageerror', (e) => errors.push(String(e)))
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url())
})
// Compare the rendered island separately from toolbar focus and selection state.
async function scene() {
  // Cutting through a bridge shows the undo hint over the scene.
  await page.locator('#toast').waitFor({ state: 'hidden', timeout: 4500 })
  await pause(180)
  return page.screenshot({ clip: { x: 120, y: 94, width: 1224, height: 770 } })
}
function matches(a, b) {
  const lhs = PNG.sync.read(a).data,
    rhs = PNG.sync.read(b).data
  // Hardware multisampling can vary on triangle edges between draws.
  let changed = 0
  for (let i = 0; i < lhs.length; i += 4) {
    if (lhs[i] !== rhs[i] || lhs[i + 1] !== rhs[i + 1] || lhs[i + 2] !== rhs[i + 2]) changed++
  }
  console.log('Scene pixels changed', changed, 'of', lhs.length / 4)
  return changed < (lhs.length / 4) * 0.0002
}
async function checkRail() {
  const layout = await page.evaluate(() => {
    const tools = document.querySelector('.editor .tools')
    const rail = tools.getBoundingClientRect()
    const buttons = [...tools.querySelectorAll('[data-tool]')]
    const pos = buttons.map((b) => b.getBoundingClientRect())
    const header = document.querySelector('.scene-actions').getBoundingClientRect()
    const brand = document.querySelector('.brand').getBoundingClientRect()
    // On phones the header can use the space directly above the tool strip.
    // Keep a gap to the logo and check that each action has its own hit target.
    const actions = [...document.querySelectorAll('.scene-actions button')].filter(
      (b) => b.getClientRects().length,
    )
    return {
      left: rail.left >= 0 && rail.left <= 40 && rail.width <= 98,
      fits: rail.bottom <= innerHeight && rail.top >= header.bottom,
      vertical: pos.every((r, i) => r.left === pos[0].left && (!i || r.top >= pos[i - 1].bottom)),
      reachable: pos.every((r, i) =>
        buttons[i].contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)),
      ),
      shortcuts: buttons.map((b) => b.getAttribute('aria-keyshortcuts')).join(''),
      clear: ['.settings', '#cycle', '#rivers-menu', '#clock', '#audio'].every(
        (s) => !document.querySelector(s).getClientRects().length,
      ),
      right:
        header.right <= innerWidth &&
        header.left > brand.right &&
        (innerWidth <= 540 ? header.bottom < rail.top : header.left > rail.right) &&
        ['undo', 'save', 'saved', 'new'].every((id) => actions.some((b) => b.id === id)) &&
        actions.every((b) => {
          const r = b.getBoundingClientRect()
          return (
            r.width >= 24 &&
            r.height >= 24 &&
            b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
          )
        }),
    }
  })
  assert.deepEqual(layout, {
    left: true,
    fits: true,
    vertical: true,
    reachable: true,
    shortcuts: '1234567',
    clear: true,
    right: true,
  })
}
const press = (key) => page.keyboard.press(key)
const mouse = page.mouse
const pause = (ms) => page.waitForTimeout(ms)
const status = (msg) => console.log('✓', msg)
const click = (selector) => page.locator(selector).click({ timeout: 3500 })
async function shot(name) {
  await pause(160)
  return await page.screenshot({ path: dir + '/' + name + '.png' })
}
async function read() {
  await pause(420)
  const raw = await page.evaluate(() => localStorage.getItem('tidelands.v1'))
  assert.ok(raw, 'No saved island')
  const [seed, encoded, ...rest] = raw.split(':')
  const meta = JSON.parse(rest.join(':'))
  const buf = Buffer.from(encoded, 'base64')
  const count = 321 ** 2
  return {
    seed,
    buf,
    meta,
    h: new Float32Array(buf.buffer, buf.byteOffset, count),
    sand: new Float32Array(buf.buffer, buf.byteOffset + count * 4, count),
    trees: new Uint8Array(buf.buffer, buf.byteOffset + count * 8, count),
  }
}
function treeCount(state) {
  return state.trees.filter(Boolean).length
}
async function drag(from, to, steps = 1, hold = 0, button = 'left') {
  await mouse.move(...from)
  await mouse.down({ button })
  await mouse.move(...to, { steps })
  if (hold) await pause(hold)
  await mouse.up({ button })
}
async function seed(value) {
  await click('#new')
  await page.fill('#seed', value)
  await click('#island-form .primary')
  return await read()
}
try {
  await page.goto('http://127.0.0.1:4281')
  await page.waitForSelector('#start-game:enabled', { timeout: 10000 })
  await shot('start')
  await page.click('#start-game', { timeout: 10000 })
  await page.waitForSelector('#new', { timeout: 8000 })
  await pause(500)
  await checkRail()
  const initial = await shot('opening')
  assert.ok(initial.length > 230000, 'missing WebGL scene')
  await pause(250)
  assert.ok(initial.equals(await page.screenshot()), 'reduced motion was not static')
  status('Desktop opens directly into rendered, motion-reduced island')
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
  const audit = async () =>
    page.evaluate(async () =>
      (
        await window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } })
      ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    )
  const findings = await audit()
  await press('?')
  await shot('controls')
  findings.push(...(await audit()))
  await press('Escape')
  await click('#new')
  await page.fill('#seed', '0')
  await click('#island-form .primary')
  assert.ok(await page.isVisible('#island-dialog'))
  await click('#cancel')
  status('Help, seed validation and cancel')
  await press(']')
  assert.equal(await page.inputValue('#radius'), '4')
  await click('[data-tool="0"]')
  await click('#brush-reset')
  assert.equal(await page.inputValue('#radius'), '3.5')
  const base = await seed('2471')
  assert.equal(base.seed, '2471')
  const foothill = [402, 579]
  await mouse.move(...foothill)
  await shot('preview')
  await drag(foothill, foothill, 1, 540)
  const hill = await read()
  const diff = hill.h.map((v, i) => v - base.h[i])
  assert.ok(Math.max(...diff) > 1)
  assert.ok(diff.filter((v) => v > 0).length < 430, 'stationary brush drifted')
  status('Raise hold and stationary footprint')
  await press('3')
  await drag(foothill, [402, 564], 3, 440)
  const smooth = await read()
  assert.ok(!hill.buf.equals(smooth.buf))
  status('Smooth hill')
  await press('2')
  await drag([402, 567], [438, 572], 3)
  const low = await read()
  assert.ok(low.h.some((v, i) => v < smooth.h[i] - 0.05))
  status('Lower stroke')
  await press('4')
  await drag([925, 572], [1111, 530], 2)
  const beach = await read()
  assert.ok(beach.sand.some((v) => v > 0.5))
  assert.deepEqual(beach.h, low.h)
  status('Sand mask preserves height')
  await press('6')
  await drag([968, 560], [1085, 522], 8)
  const planted = await read()
  assert.ok(treeCount(planted) > treeCount(beach))
  await press('e')
  await drag([968, 560], [1085, 522], 4)
  const erased = await read()
  assert.ok(treeCount(erased) < treeCount(planted))
  await press('Control+z')
  assert.ok((await read()).buf.equals(planted.buf))
  status('Plant, erase, undo including all pines')
  await press('5')
  await drag([1114, 760], [1035, 465])
  await mouse.move(9, 450)
  const cut = await read()
  const submerged = cut.h.map((v, i) => (v < 0 && planted.h[i] >= 0 ? 1 : 0))
  assert.ok(submerged.reduce((a, b) => a + b, 0) > 350)
  assert.ok(!cut.trees.some((t, i) => t && cut.h[i] <= 0))
  assert.ok(!cut.meta.parts.some((p) => p.kind === 'bridge' && p.royal))
  assert.match(await page.textContent('#toast'), /Undo to restore/)
  await shot('channel')
  const carved = await scene()
  status('Fast ocean channel, submerged tree removal')
  await click('#undo')
  assert.ok((await read()).buf.equals(planted.buf))
  assert.deepEqual((await read()).meta.parts, planted.meta.parts)
  await mouse.move(9, 450)
  await shot('before-channel')
  assert.ok(!matches(carved, await scene()))
  await click('#redo')
  assert.ok((await read()).buf.equals(cut.buf))
  status('Single-step undo/redo restores all three buffers exactly')
  await drag([491, 516], [761, 589], 12, 0, 'right')
  await mouse.wheel(0, -366)
  await shot('orbit')
  assert.ok((await read()).buf.equals(cut.buf))
  await click('#reset')
  await mouse.move(9, 450)
  await shot('reset')
  assert.ok(matches(carved, await scene()))
  status('Orbit, zoom, reset preserve edited scene')
  await page.reload()
  await page.click('#start-game', { timeout: 10000 })
  await page.waitForSelector('#new')
  await mouse.move(9, 450)
  await shot('reloaded')
  const restored = await scene()
  assert.ok(matches(carved, restored), 'render changed after reload')
  status('Rendered restoration after reload')
  const other = await seed('91237')
  assert.ok(!other.buf.equals(base.buf))
  await shot('another-seed')
  assert.ok((await seed('2471')).buf.equals(base.buf))
  status('Seed regeneration is reproducible')
  await press('7')
  assert.ok(await page.isVisible('[data-part=bridge]'))
  await click('[data-part=remove]')
  await mouse.click(814, 431)
  let built = await read()
  assert.equal(built.meta.parts.length, base.meta.parts.length - 1, 'remove bridge')
  await click('[data-tool="6"]')
  await click('[data-part=bridge]')
  await drag([723, 461], [939, 449], 6)
  built = await read()
  assert.equal(
    built.meta.parts.length,
    base.meta.parts.length,
    'bridge: ' + (await page.textContent('#toast')),
  )
  await click('[data-tool="6"]')
  await click('[data-part=pier]')
  await drag([503, 640], [505, 732], 8)
  built = await read()
  assert.equal(built.meta.parts.at(-1).kind, 'pier', 'pier: ' + (await page.textContent('#toast')))
  await click('[data-tool="6"]')
  await click('[data-part=cabin]')
  await mouse.click(1053, 503)
  built = await read()
  assert.equal(built.meta.parts.at(-1).kind, 'cabin', 'cabin: ' + (await page.textContent('#toast')))
  await mouse.move(9, 450)
  await shot('build')
  await press('Control+z')
  assert.equal((await read()).meta.parts.length, base.meta.parts.length + 1)
  await press('Control+Shift+z')
  assert.deepEqual((await read()).meta.parts, built.meta.parts)
  status('Build, remove, undo and redo bridge, pier and cabin')
  await press('1')
  for (const mode of ['golden', 'mist', 'rain', 'clear']) {
    await click('#weather')
    await click('[data-weather=' + mode + ']')
    await mouse.move(9, 450)
    await shot(mode)
    const after = await read()
    assert.ok(after.buf.equals(built.buf))
    assert.equal(after.meta.weather, mode)
    if (mode === 'rain') {
      await page.reload()
      await page.click('#start-game', { timeout: 10000 })
      await page.waitForSelector('#weather')
      assert.match(await page.textContent('#weather'), /Rain/i)
      assert.deepEqual((await read()).meta.parts, built.meta.parts)
      await shot('rain-reload')
    }
  }
  status('Four weather settings with persistence and no terrain changes')
  await seed('2471')
  await page.focus('#scene')
  await press('d')
  await press('Space')
  await pause(50)
  assert.ok(await page.isEnabled('#undo'))
  status('Keyboard sculpt')
  for (const [width, height] of [
    [320, 568],
    [375, 812],
    [568, 320],
    [844, 390],
    [1024, 500],
    [1024, 720],
    [1366, 768],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await checkRail()
    await shot('desktop-' + width)
    assert.ok(
      await page.evaluate(() =>
        [...document.querySelectorAll('.dock button,.scene-actions button,#reset')].every((b) => {
          const r = b.getBoundingClientRect()
          return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight
        }),
      ),
    )
  }
  status('Controls fit desktop and short landscape screens')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await mouse.move(15, 450)
  await pause(350)
  const still = await page.screenshot()
  await pause(350)
  assert.ok(!still.equals(await page.screenshot()), 'Sea failed to animate')
  const bench = async () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          let t = performance.now(),
            n = 0
          function tick(now) {
            n++
            if (now - t > 1500) resolve(Math.round((1000 * (n - 1)) / (now - t)))
            else requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }),
    )
  const idle = await bench()
  await mouse.move(438, 556)
  await mouse.down()
  const edit = await bench()
  await mouse.up()
  console.log('Headless Chrome animation callbacks/s 1440×900, idle', idle, 'holding Raise', edit)
  console.log('Accessibility findings', JSON.stringify(findings))
  assert.deepEqual(errors, [])
  assert.deepEqual(findings, [])
  status('No console, network or automated WCAG A/AA findings')
} finally {
  await browser.close()
  server.httpServer.close()
}
