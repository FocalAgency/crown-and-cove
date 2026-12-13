import { chromium } from 'playwright'
import { preview } from 'vite'
import { strict as assert } from 'node:assert'
import { mkdirSync, existsSync } from 'node:fs'

const server = await preview({ preview: { port: 4297, strictPort: true, host: '127.0.0.1' } })
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL || (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
const wait = (ms) => p.waitForTimeout(ms)
const click = (s) => p.click(s, { timeout: 4000 })
mkdirSync('test-output/editor', { recursive: true })
async function shot(name) {
  await p.mouse.move(9, 9)
  await wait(180)
  await p.screenshot({ path: 'test-output/editor/' + name + '.png' })
  assert.deepEqual(errors, [])
}
await p.addInitScript(() => {
  window.levels = []
  const Context = window.AudioContext
  window.AudioContext = class extends Context {
    constructor(...args) {
      super(...args)
      const meter = this.createAnalyser()
      const samples = new Float32Array(meter.fftSize)
      const dest = this.destination
      const native = AudioNode.prototype.connect
      AudioNode.prototype.connect = function (node, ...args) {
        if (node === dest) native.call(this, meter)
        return native.call(this, node, ...args)
      }
      setInterval(() => {
        meter.getFloatTimeDomainData(samples)
        window.levels.push(this.state === 'running' ? Math.max(...samples.map(Math.abs)) : 0)
      }, 45)
    }
  }
})
try {
  await p.addInitScript(() => {
    const observer = new MutationObserver(() => {
      if (document.querySelector('progress')?.value !== 3) return
      observer.disconnect()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }))
      window.checkedLoadingShortcut = true
    })
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['value'] })
  })
  let release
  const held = new Promise((resolve) => {
    release = resolve
  })
  const requested = []
  await p.route('**/*.glb', async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop().split('-')[0]
    requested.push(name)
    if (name === 'cast') await held
    await route.continue()
  })
  await p.goto('http://127.0.0.1:4297', { waitUntil: 'domcontentloaded' })
  await p.waitForFunction(() => document.querySelector('progress').value === 1)
  await p.keyboard.press('Enter')
  assert.ok(await p.isDisabled('#start-game'))
  assert.ok(await p.isVisible('#load'))
  assert.equal(await p.textContent('#loading-stage'), 'Loading terrain and models')
  assert.ok(await p.isVisible('#chart'))
  assert.equal(await p.title(), 'Crown & Cove · Cornwall, England · 1860')
  assert.ok(await p.getByRole('main', { name: 'Crown & Cove island studio' }).isVisible())
  const welcome = p.getByRole('region', { name: 'Welcome to Crown & Cove' })
  const title = welcome.getByRole('heading', { name: 'Crown & Cove', exact: true })
  const tagline = welcome.getByText('Shape the land. Build a kingdom. Watch it come alive.', { exact: true })
  assert.ok(
    (await title.isVisible()) && (await tagline.isVisible()),
    'Name and tagline visible while loading',
  )
  assert.equal(await p.evaluate(() => localStorage.getItem('tidelands.v1')), null)
  release()
  await p.waitForSelector('#start-game:enabled')
  assert.ok(
    (await title.isVisible()) && (await tagline.isVisible()),
    'Name and tagline stay visible at Start',
  )
  await p.setViewportSize({ width: 375, height: 812 })
  const heading = await title.boundingBox()
  assert.ok(
    heading.y > 812 / 2 && heading.x > 0 && heading.x + heading.width < 375,
    'Portrait title sits beneath the island on a single line',
  )
  assert.ok(heading.height < 60)
  await p.setViewportSize({ width: 1366, height: 768 })
  assert.ok(await p.evaluate(() => window.checkedLoadingShortcut))
  assert.equal(await p.locator('dialog[open]').count(), 0)
  assert.deepEqual(requested.sort(), ['cast', 'island'])
  assert.equal(await p.locator('progress').evaluate((el) => el.value === el.max), true)
  await p.unroute('**/*.glb')
  await click('#start-game')
  assert.equal(await p.locator('.brand > div').evaluate((el) => el.firstChild.textContent), 'Crown & Cove')
  assert.equal(await p.locator('.world-bar,.transport').count(), 0, 'No top-middle bar')
  assert.ok(await p.isHidden('.settings'))
  for (const id of ['cycle', 'audio', 'world-menu', 'rivers-menu']) {
    assert.ok(await p.isHidden('#conditions #' + id))
  }
  assert.equal(
    await p.locator('.tools kbd,.section-title').count(),
    0,
    'No permanent shortcut badges or redundant headings',
  )
  assert.equal(await p.locator('.tools [data-tool]').count(), 7)
  assert.equal(await p.locator('#reset, #compass').count(), 1, 'Compass and reset share one control')
  assert.ok(await p.locator('#reset #needle').count())
  const dock = await p.locator('.tools').boundingBox()
  assert.ok(dock.x < 32 && dock.width <= 72 && dock.height > dock.width * 4, 'Compact left tools')
  await click('[data-tool="0"]')
  const brush = await p.locator('.settings').boundingBox()
  assert.ok(brush.x >= dock.x + dock.width, 'Brush panel opens beside tools')
  await p.keyboard.press('Escape')
  assert.ok(await p.isHidden('.settings'))
  assert.ok(await p.locator('[data-tool="0"]').evaluate((el) => el === document.activeElement))
  await p.keyboard.press('ArrowRight')
  assert.ok(await p.locator('#radius').evaluate((el) => el === document.activeElement))
  await p.keyboard.press('Escape')
  await p.keyboard.press('ArrowDown')
  assert.ok(await p.locator('[data-tool="1"]').evaluate((el) => el === document.activeElement))
  await p.focus('#scene')
  await p.keyboard.press('e')
  await p.keyboard.press('Escape')
  assert.ok(
    await p.locator('#scene').evaluate((el) => el === document.activeElement),
    'Canvas keeps focus after closing shortcut settings',
  )
  assert.ok(
    await p.getByRole('button', { name: 'Erase trees' }).isVisible(),
    'Active tree eraser remains apparent',
  )
  assert.match(await p.getAttribute('[data-tool="5"]', 'data-tip'), /Erase trees/)
  for (let i = 0; i < 7; i++) {
    const key = String(i + 1)
    await p.keyboard.press(key)
    assert.equal(await p.getAttribute('.tools [aria-pressed=true]', 'aria-keyshortcuts'), key)
    assert.equal(await p.isVisible('#parts'), i === 6)
    assert.equal(await p.isVisible('#tree-mode'), i === 5)
    assert.equal(await p.isVisible('#radius'), i !== 6)
  }
  await p.keyboard.press('1')
  assert.equal(await p.locator('#raid, #saga').count(), 0, 'No cinematic controls or dialog')
  assert.equal(await p.getByRole('button', { name: /viking|raid/i }).count(), 0)
  await click('#weather')
  assert.ok(await p.isHidden('.settings'))
  for (const id of ['cycle', 'audio', 'world-menu', 'rivers-menu']) {
    assert.ok(await p.isVisible('#conditions #' + id))
  }
  const rivers = p.getByRole('button', { name: 'Rivers and tides', exact: true })
  await rivers.focus()
  await p.keyboard.press('Enter')
  assert.equal(await rivers.getAttribute('aria-expanded'), 'true')
  await p.keyboard.press('Escape')
  assert.equal(await rivers.getAttribute('aria-expanded'), 'false')
  await rivers.click()
  await p.locator('#water-panel #erode').evaluate((el) => {
    const controls = [...el.closest('section').querySelectorAll('button:not(:disabled)')]
    controls.at(-1).focus()
  })
  await p.keyboard.press('Tab')
  assert.equal(await p.getAttribute('#rivers-menu', 'aria-expanded'), 'false', 'Leaving a tray closes it')
  assert.ok(await p.isHidden('#conditions'))
  await shot('editor')
  const hour = await p.textContent('#clock')
  await wait(520)
  assert.notEqual(await p.textContent('#clock'), hour)
  await click('#weather')
  await click('#cycle')
  await click('#world-menu')
  await p.locator('#hour').evaluate((el) => {
    el.value = '23.98'
    el.dispatchEvent(new Event('input'))
  })
  await click('[data-speed="20"]')
  const season = await p.textContent('#season-name')
  await click('#cycle')
  await p.waitForFunction((s) => document.querySelector('#season-name').textContent !== s, season, {
    timeout: 18000,
  })
  await click('#cycle')
  await click('#world-menu')
  await click('#audio')
  await wait(850)
  const peak = await p.evaluate(() => Math.max(...levels))
  console.log('Synthesized ambient peak', peak)
  assert.ok(peak > 0.015 && peak < 1)
  await click('#audio')
  await wait(290)
  assert.equal(await p.evaluate(() => Math.max(...levels.slice(-3))), 0)
  assert.deepEqual(errors, [])
  await p.keyboard.press('Escape')
  await p.setViewportSize({ width: 375, height: 812 })
  assert.ok(
    await p.locator('.tools button').evaluateAll((buttons) =>
      buttons.every((button) => {
        const label = document.createRange()
        label.selectNodeContents(button.lastChild)
        const size = button.getBoundingClientRect()
        return (
          parseFloat(getComputedStyle(button).fontSize) >= 11 &&
          label.getBoundingClientRect().width < size.width &&
          button.contains(document.elementFromPoint(size.x + size.width / 2, size.y + size.height / 2))
        )
      }),
    ),
    'All seven phone labels fit and their buttons are reachable',
  )
  await click('#weather')
  await rivers.click()
  const tray = p.locator('#water-panel')
  await tray.waitFor({ state: 'visible' })
  const within = await p.evaluate(() => {
    const rect = (selector) => document.querySelector(selector).getBoundingClientRect()
    return (
      rect('.brand').right <= rect('.scene-actions').left &&
      rect('.tools').right < rect('#conditions').left &&
      rect('#water-panel').right <= innerWidth &&
      rect('#water-panel').left >= 0 &&
      rect('#water-panel').bottom <= innerHeight
    )
  })
  assert.ok(within, 'Rivers panel and header controls fit a narrow window')
  await shot('narrow-rivers')
  await tray.getByRole('button', { name: 'Close' }).click()
  assert.equal(await rivers.getAttribute('aria-expanded'), 'false')
  await p.keyboard.press('Escape')
  assert.ok(await p.isHidden('#conditions'))
  assert.ok(
    await p.evaluate(() => {
      const texture = getComputedStyle(document.querySelector('.tools button'), '::before').backgroundImage
      return (
        texture !== 'none' &&
        getComputedStyle(document.querySelector('.tools button'), '::before').pointerEvents === 'none'
      )
    }),
    'Sea-glass texture is present and leaves the button clickable',
  )
  await click('[data-tool="6"]')
  await click('[data-part=castle]')
  assert.equal(await p.getAttribute('[data-part=castle]', 'aria-pressed'), 'true')
  await p.keyboard.press('Escape')
  assert.ok(await p.isHidden('.settings'))
  const offline = await browser.newPage()
  await offline.route('**/*.glb', (route) => route.abort())
  await offline.goto('http://127.0.0.1:4297')
  await offline.waitForSelector('progress', { state: 'detached', timeout: 6000 })
  assert.match(await offline.textContent('#loading-stage'), /island models/i)
  assert.ok(await offline.isDisabled('#start-game'))
  await offline.unroute('**/*.glb')
  await offline.getByRole('button', { name: 'Try again' }).click({ timeout: 2000 })
  await offline.waitForSelector('#start-game:enabled', { timeout: 10000 })
  await offline.close()
  console.log('Editor layout, rivers, time, seasons, ambient audio and missing model handling passed')
} finally {
  await browser.close()
  await server.close()
}
