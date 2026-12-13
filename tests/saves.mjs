import { strict as assert } from 'node:assert'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'

const host = '127.0.0.1'
const port = 4298
const server = await preview({ preview: { host, port, strictPort: true } })
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL || (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const key = 'tidelands.v1'
const errors = []
async function open(context) {
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`http://${host}:${port}`)
  await page.waitForSelector('#start-game:enabled')
  return page
}
async function reload(page) {
  await page.reload()
  await page.waitForSelector('#start-game:enabled')
}
const read = (page) => page.evaluate((k) => localStorage.getItem(k), key)
const start = (page) => page.click('#start-game')
async function replace(page) {
  await page.click('#new')
  await page.fill('#seed', '91237')
  await page.click('#island-form .primary')
  await page.waitForFunction((k) => localStorage.getItem(k)?.startsWith('91237:'), key)
}

async function checkLibrary() {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const p = await open(context)
  await start(p)
  const saved = () =>
    p.waitForFunction(() => document.querySelector('#toast').textContent.includes('Saved to'))
  const copies = p.locator('#saved-list li')
  await p.click('#saved')
  await p.getByText('No saved islands yet.').waitFor()
  await p.keyboard.press('Escape')
  await p.click('#save')
  await saved()
  const original = await read(p)
  assert.ok(original.startsWith('2471:'), 'Can save an untouched island')
  await p.click('#new')
  const first = await p.inputValue('#seed')
  await p.waitForSelector('#seed-map:not([hidden])')
  const before = await p.locator('#seed-map').evaluate((c) => c.toDataURL())
  await p.click('#random')
  assert.notEqual(await p.inputValue('#seed'), first)
  assert.notEqual(await p.locator('#seed-map').evaluate((c) => c.toDataURL()), before)
  assert.ok(await p.textContent('#highlight'))
  await p.click('#cancel')
  assert.equal((await read(p)) === original, true, 'Preview changed the island')
  await p.click('#weather')
  await p.click('#world-menu')
  await p.click('[data-season=winter]')
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await p.click('#weather')
  await p.click('[data-weather=rain]')
  await p.keyboard.press('3')
  assert.match(await p.textContent('#guidance'), /height/)
  await p.keyboard.press('Escape')
  await p.mouse.move(486, 375)
  await p.mouse.down()
  await p.mouse.move(589, 390, { steps: 8 })
  await p.mouse.up()
  await p.waitForSelector('#undo:enabled')
  await p.keyboard.press('Control+s')
  await p.waitForFunction(() => !document.querySelector('#save').disabled)
  const edited = await read(p)
  assert.ok(edited.split(':')[1] !== original.split(':')[1])
  assert.ok(edited.includes('"season":"winter"'))
  await p.click('#undo')
  await p.waitForFunction(
    ([k, record]) => localStorage.getItem(k) !== record && document.querySelector('#redo:enabled'),
    [key, edited],
  )
  assert.ok((await read(p)).split(':')[1] === original.split(':')[1], 'Level drag undoes as a single edit')
  await p.click('#redo')
  await replace(p)
  assert.equal(await p.textContent('#season-name'), 'Summer')
  await reload(p)
  await start(p)
  await p.click('#saved')
  await copies.nth(1).waitFor()
  assert.equal(await copies.count(), 2)
  assert.match(await copies.first().innerText(), /Copy 2/)
  assert.match(await copies.last().innerText(), /Copy 1/)
  await copies.first().locator('.open-copy').click()
  assert.match(await p.innerText('#copy-title'), /copy 2/)
  await p.click('#copy-cancel')
  assert.ok((await read(p)).startsWith('91237:'))
  await copies.first().locator('.open-copy').click()
  await p.click('#copy-confirm')
  await p.waitForSelector('#library[open]', { state: 'hidden' })
  assert.ok((await read(p)) === edited, 'Reloaded exact saved edit')
  assert.equal(await p.textContent('#season-name'), 'Winter')
  assert.equal(await p.getAttribute('[data-weather=rain]', 'aria-pressed'), 'true')
  assert.ok(await p.isDisabled('#undo'))
  await p.click('#saved')
  await copies.first().locator('.delete-copy').click()
  await p.click('#copy-cancel')
  assert.equal(await copies.count(), 2)
  await copies.first().locator('.delete-copy').click()
  await p.click('#copy-confirm')
  await copies.nth(1).waitFor({ state: 'detached' })
  assert.equal(await copies.count(), 1)
  assert.ok((await read(p)) === edited, 'Deleting a copy changed the active island')
  await p.keyboard.press('Escape')
  await reload(p)
  await start(p)
  assert.ok((await read(p)) === edited)
  assert.equal(await p.textContent('#season-name'), 'Winter')
  // A damaged thumbnail must not make any other saved island unavailable.
  await p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('crown-and-cove')
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction(['cards', 'islands'], 'readwrite')
          tx.objectStore('cards').put({ id: 3, seed: 1, season: 'winter', time: Date.now(), map: null })
          tx.objectStore('islands').put('damaged', 3)
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onabort = () => reject(tx.error)
        }
        request.onerror = () => reject(request.error)
      }),
  )
  await p.click('#saved')
  await copies.nth(1).waitFor()
  await copies.first().locator('.open-copy').click()
  await p.click('#copy-confirm')
  await p.waitForSelector('#copy-error:not(:empty)')
  assert.ok((await read(p)) === edited)
  await p.click('#copy-cancel')
  await copies.last().locator('.open-copy').click()
  await p.click('#copy-confirm')
  await p.waitForSelector('#library[open]', { state: 'hidden' })
  assert.ok((await read(p)) === original)
  await p.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await p.click('#save')
  assert.match(await p.textContent('#toast'), /Could not save/)
  await p.click('#saved')
  await copies.nth(1).waitFor()
  assert.equal(await copies.count(), 2)
  await context.close()
  console.log('Manual Save, seed charts, Smooth, undo, saved copies and safe restoration passed')
}

try {
  await checkLibrary()
  // Normal motion starts the clock. Leaving the welcome screen must still
  // be read-only, even if a previous save cannot be decoded.
  const context = await browser.newContext({ reducedMotion: 'no-preference' })
  const first = await open(context)
  await reload(first)
  assert.ok((await read(first)) === null, 'Reload before Start created a save')
  const invalid = 'incomplete local save'
  await first.evaluate(([k, v]) => localStorage.setItem(k, v), [key, invalid])
  await reload(first)
  await reload(first)
  assert.ok((await read(first)) === invalid, 'The welcome screen replaced an unreadable save')
  await start(first)
  await first.waitForTimeout(3360)
  assert.match(await first.textContent('#toast'), /New island/i)
  await reload(first)
  assert.ok((await read(first)) === invalid, 'The running fallback clock replaced an unreadable save')
  await start(first)
  await replace(first)
  await first.locator('#toast').waitFor({ state: 'hidden' })
  await first.click('#weather')
  await first.click('#world-menu')
  await first.click('[data-season=winter]')
  await reload(first)
  await start(first)
  assert.equal(await first.textContent('#season-name'), 'Winter')
  console.log('Welcome, unreadable-save recovery and deliberate replacement passed')

  // Both tabs start with the same seed. A change of weather in one makes
  // the other tab stale even though its seed and terrain still match.
  const second = await open(context)
  await start(second)
  await first.click('#weather')
  await first.click('[data-weather=rain]')
  const current = await read(first)
  assert.ok(current.includes('"weather":"rain"'))
  await second.click('#weather')
  await second.click('[data-weather=mist]')
  await second.click('#save')
  await second.waitForTimeout(3360)
  assert.match(await second.textContent('#toast'), /another tab/i)
  assert.ok((await read(first)) === current, 'Stale weather update replaced the newer save')
  await reload(second)
  assert.ok((await read(first)) === current, 'Stale pagehide replaced the newer save')
  await start(second)
  assert.equal(await second.getAttribute('[data-weather=rain]', 'aria-pressed'), 'true')
  assert.equal(await second.textContent('#season-name'), 'Winter')
  assert.deepEqual(errors, [])
  console.log('Two-tab save conflict and reload passed')
} finally {
  await browser.close()
  await server.close()
}
