import { chromium } from 'playwright'
import { preview } from 'vite'
import { strict as assert } from 'node:assert'
import { existsSync, mkdirSync } from 'node:fs'
import { PNG } from 'pngjs'

const server = await preview({ preview: { port: 4294, host: '127.0.0.1', strictPort: true } })
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL || (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const dir = 'test-output/coast'
mkdirSync(dir, { recursive: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error' || /context lost/i.test(m.text())) errors.push(m.text())
})
page.on('pageerror', (e) => errors.push(e.message))
async function shot(name) {
  await page.mouse.move(5, 510)
  await page.waitForTimeout(300)
  const png = await page.screenshot({ path: dir + '/' + name + '.png' })
  assert.deepEqual(errors, [])
  return PNG.sync.read(png)
}
try {
  await page.goto('http://127.0.0.1:4294')
  await page.waitForSelector('#start-game:enabled', { timeout: 15000 })
  assert.match(await page.textContent('.mast'), /Cornwall, England · 1860/)
  await shot('welcome')
  await page.keyboard.press('Enter')
  await page.waitForSelector('.editor:visible')
  await shot('island')
  for (const [name, x, y] of [
    ['beacon', 1221, 443],
    ['trackpad', 1221, 443],
    ['mill', 504, 531],
    ['village', 317, 540],
    ['bridge', 813, 426],
    ['cliff', 555, 315],
    ['pasture', 1032, 546],
  ]) {
    await page.click('#reset')
    await page.mouse.move(x, y)
    const ticks = name === 'trackpad' ? 20 : 1
    for (let i = 0; i < ticks; i++) await page.mouse.wheel(0, -1190 / ticks)
    const { data, width } = await shot(name)
    if (name === 'beacon' || name === 'trackpad') {
      let red = 0,
        gold = 0
      // Sample the flag to the right of the lighthouse, clear of the controls.
      for (let i = 94 * width * 4; i < 804 * width * 4; i += 4) {
        if ((i / 4) % width < width / 2 + 126) continue
        const r = data[i],
          g = data[i + 1],
          b = data[i + 2]
        if (r > 98 && r > g * 3 && r > b * 1.75) red++
        if (r > 142 && g > 100 && b < g * 0.62 && r > g * 1.12) gold++
      }
      console.log('Royal cloth and gold detailing', red, gold)
      assert.ok(red > 17000 && gold > 5000)
    }
  }
  await page.click('#reset')
  await page.keyboard.press('7')
  assert.match(await page.textContent('[data-part=cabin]'), /Cottage/)
  assert.deepEqual(errors, [])
  await page.click('[data-part=castle]')
  const buildingSite = [1052, 513]
  await page.mouse.click(...buildingSite)
  await page.keyboard.press('1')
  await page.mouse.move(...buildingSite)
  await page.mouse.wheel(0, -1190)
  const { data } = await shot('keep')
  let crimson = 0
  for (let i = 0; i < data.length; i += 4)
    if (data[i] > 90 && data[i] > data[i + 1] * 4 && data[i] > data[i + 2] * 2) crimson++
  assert.ok(crimson > 700, 'Castle must carry a royal standard')
  console.log('Cornwall opening, close-ups and building labels passed')
} finally {
  await browser.close()
  await server.close()
}
