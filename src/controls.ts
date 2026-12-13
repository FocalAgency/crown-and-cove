import { maintainSites } from './placement'
import { createAmbience } from './ambience'
import { growForest, seaLevel } from './simulation'
import { seasons, type World } from './world'
import type { createView } from './view'
import type { setupUI } from './ui'
import type { Point } from './structures'
import './controls.css'

const paths = {
  play: 'M7 4 20 12 7 20Z',
  pause: 'M7 5v14M17 5v14',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  moon: 'M20 15A9 9 0 0 1 9 3a9.2 9.2 0 1 0 11 12Z',
  water: 'M2 8q3-4 6 0t6 0 6 0M2 13q3-4 6 0t6 0 6 0M2 18q3-4 6 0t6 0 6 0',
  sound: 'M3 9h4l5-5v16l-5-5H3ZM16 9q3 3 0 6m3-9q6 6 0 12',
  muted: 'M3 9h4l5-5v16l-5-5H3ZM16 9l6 6m0-6-6 6',
  down: 'M9 6l6 6-6 6',
  close: 'M6 6l12 12m0-12L6 18',
}
const glyph = (key: keyof typeof paths) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="${key === 'play' ? 'currentColor' : 'none'}"><path d="${paths[key]}"/></svg>`
const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1)
const clock = (hour: number) =>
  [Math.floor(hour), Math.floor(hour * 60 + 0.00001) % 60].map((x) => String(x).padStart(2, '0')).join(':')
const header = (slider: string, name: string, output: string) =>
  `<header><label for="${slider}">${name} <output id="${output}"></output></label>
  <button data-close aria-label="Close">${glyph('close')}</button></header>`
export function controls(
  world: World,
  view: ReturnType<typeof createView>,
  ui: ReturnType<typeof setupUI>,
  change: (before?: ReturnType<World['snapshot']>) => void,
) {
  const root = document.createElement('div')
  root.className = 'environment'
  document.querySelector('#conditions')!.append(root)
  root.innerHTML = `
 <div class="simulation" role="group" aria-label="Island simulation">
 <button id="cycle" aria-label="Play day cycle" title="Play day cycle">${glyph('play')}</button>
 <button id="world-menu" aria-label="Time and seasons" aria-describedby="clock-detail" aria-expanded="false" aria-controls="clock-panel"><span id="hour-icon"></span><span class="clock-copy"><span>Time &amp; seasons</span><span id="clock-detail"><span id="clock"></span> · <span id="season-name"></span></span></span>${glyph('down')}</button>
 <button id="audio" aria-label="Ambient sound" aria-pressed="false" title="Enable ambient sound">${glyph('muted')}</button>
 <button id="rivers-menu" aria-label="Rivers and tides" aria-expanded="false" aria-controls="water-panel">${glyph('water')}Rivers &amp; tides${glyph('down')}</button>
 </div>
 <section id="clock-panel" class="tray" aria-label="Time and seasons" hidden>
 ${header('hour', 'Time of day', 'time-label')}
 <input id="hour" type="range" min="0" max="23.99" step=".01">
 <div class="options" aria-label="Playback speed" role="group">${[1, 5, 20].map((n) => `<button data-speed="${n}" aria-pressed="${n === 1}">${n}×</button>`).join('')}<button id="next-day">Next day</button></div>
 <div class="subhead">Season</div>
 <div class="options" role="group" aria-label="Season">${seasons.map((s) => `<button data-season="${s}">${capitalize(s)}</button>`).join('')}</div>
 <label class="check"><input id="growth" type="checkbox"> Forest regrowth</label>
 <small>Seasons change every three days. Farms and villages grow as days pass.</small>
 </section>
 <section class="tray" id="water-panel" aria-label="Rivers and tides" hidden>
 ${header('sea', 'Sea level', 'sea-label')}
 <input id="sea" type="range" min="-2" max="2" step=".05">
 <label class="check"><input id="tides" type="checkbox"> Tides follow the clock</label>
 <div class="subhead" id="sources">Springs</div>
 <div class="options"><button data-action="spring">Add spring</button><button data-action="remove">Remove</button><button id="erode">Erode bed</button></div>
 <small>Place a spring uphill. Hollows fill until water spills over the lowest edge.</small>
 </section>`
  const placement = document.createElement('div')
  placement.className = 'panel placement'
  placement.setAttribute('role', 'status')
  placement.hidden = true
  placement.innerHTML = '<span></span><button id="end-source">Done</button>'
  document.getElementById('ui')!.append(placement)
  const done = placement.querySelector('button')!
  const weather = document.getElementById('weather')!
  const get = (id: string) => root.querySelector<HTMLButtonElement>('#' + id)!
  const input = (id: string) => root.querySelector<HTMLInputElement>('#' + id)!
  const c = world.climate,
    ambience = createAmbience()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let playing = false,
    speed = 1,
    mode = '',
    lastMinute = '',
    lastIcon = '',
    lastSeason = '',
    lastSave = 0
  const slots = ['clock-panel', 'water-panel']
  const buttons = ['world-menu', 'rivers-menu']
  function show(index = -1) {
    slots.forEach((id, i) => {
      get(id).hidden = i !== index
      get(buttons[i]).setAttribute('aria-expanded', String(i === index))
    })
    if (index >= 0) {
      sync()
      const tray = get(slots[index])
      tray.querySelector<HTMLButtonElement>('[data-close]')!.focus({ preventScroll: true })
      tray.scrollIntoView({ block: 'nearest' })
    }
  }
  function cancel() {
    show()
    if (mode) ui.highlightTool(true)
    mode = ''
    view.pins.visible = false
    placement.hidden = true
    document.body.classList.remove('source-active')
  }
  function sync() {
    const val = clock(c.hour)
    if (val !== lastMinute) {
      get('clock').textContent = val
      get('time-label').textContent = 'Day ' + (c.day + 1) + ' · ' + val
      lastMinute = val
    }
    if (lastSeason !== c.season) {
      get('season-name').textContent = capitalize(c.season)
      lastSeason = c.season
    }
    const icon = c.hour >= 6 && c.hour < 18 ? 'sun' : 'moon'
    if (icon !== lastIcon) {
      get('hour-icon').innerHTML = glyph(icon)
      lastIcon = icon
    }
    if (!get('clock-panel').hidden) {
      input('hour').value = String(c.hour)
      input('hour').setAttribute('aria-valuetext', val)
      input('hour').style.setProperty('--fill', (c.hour / 24) * 100 + '%')
      input('growth').checked = c.growth
      root
        .querySelectorAll<HTMLButtonElement>('[data-season]')
        .forEach((b) => b.setAttribute('aria-pressed', String(c.season === b.dataset.season)))
    }
    if (!get('water-panel').hidden) {
      input('sea').value = String(c.sea)
      input('sea').style.setProperty('--fill', (c.sea + 2) * 25 + '%')
      get('sea-label').textContent = seaLevel(world).toFixed(2) + ' m'
      input('tides').checked = c.tides
      get('sources').textContent =
        `Springs · ${world.springs.length}/12 · ${view.hydro.flowLength().toFixed(0)} m`
      get('erode').disabled = !view.hydro.flowLength()
      root.querySelector<HTMLButtonElement>('[data-action=remove]')!.disabled = !world.springs.length
    }
  }
  function setPlaying(enabled: boolean) {
    playing = enabled
    const button = get('cycle')
    button.innerHTML = glyph(enabled ? 'pause' : 'play')
    button.title = enabled ? 'Pause day cycle' : 'Play day cycle'
    button.setAttribute('aria-label', button.title)
  }
  function pause() {
    setPlaying(false)
    change()
  }
  get('cycle').onclick = () => (playing ? pause() : setPlaying(true))
  reduced.addEventListener('change', () => {
    if (reduced.matches && playing) pause()
  })
  function nextDay() {
    c.day++
    if (c.day % 3 === 0) c.season = seasons[(seasons.indexOf(c.season) + 1) % seasons.length]
    lastMinute = ''
    growForest(world, view.hydro.level)
    maintainSites(world)
    view.sync(true)
    sync()
    change()
  }
  get('next-day').onclick = nextDay
  input('hour').oninput = () => {
    c.hour = input('hour').valueAsNumber
    sync()
    change()
  }
  input('sea').oninput = () => {
    c.sea = input('sea').valueAsNumber
    sync()
    change()
  }
  input('growth').onchange = () => {
    c.growth = input('growth').checked
    change()
  }
  input('tides').onchange = () => {
    c.tides = input('tides').checked
    sync()
    change()
  }
  const sound = get('audio')
  let soundRevision = 0
  function soundState(enabled: boolean) {
    sound.innerHTML = glyph(enabled ? 'sound' : 'muted')
    sound.setAttribute('aria-pressed', String(enabled))
    sound.title = enabled ? 'Mute ambient sound' : 'Enable ambient sound'
  }
  sound.onclick = async () => {
    const revision = ++soundRevision
    // Give immediate feedback while the audio graph fades, even on rapid toggles.
    soundState(sound.getAttribute('aria-pressed') !== 'true')
    try {
      const enabled = await ambience.toggle()
      if (revision === soundRevision) soundState(enabled)
    } catch {
      if (revision !== soundRevision) return
      soundState(false)
      ui.notify('Sound is unavailable in this browser.')
    }
  }
  buttons.forEach(
    (id, i) =>
      (get(id).onclick = () => {
        const open = get(slots[i]).hidden
        cancel()
        show(open ? i : -1)
      }),
  )
  root.querySelectorAll<HTMLButtonElement>('[data-close]').forEach(
    (b, i) =>
      (b.onclick = () => {
        cancel()
        get(buttons[i]).focus()
      }),
  )
  root.querySelectorAll<HTMLButtonElement>('[data-season]').forEach(
    (b, i) =>
      (b.onclick = () => {
        c.season = seasons[i]
        sync()
        change()
      }),
  )
  root.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(
    (b) =>
      (b.onclick = () => {
        speed = Number(b.dataset.speed)
        root
          .querySelectorAll('[data-speed]')
          .forEach((btn) => btn.setAttribute('aria-pressed', String(btn === b)))
      }),
  )
  root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(
    (b) =>
      (b.onclick = () => {
        mode = b.dataset.action!
        ui.openWeather(false)
        view.pins.visible = true
        ui.highlightTool(false)
        placement.hidden = false
        done.focus({ preventScroll: true })
        document.body.classList.add('source-active')
        placement.querySelector('span')!.textContent =
          mode === 'spring' ? 'Click dry land to place a spring' : 'Click a spring ring to remove it'
        change()
      }),
  )
  done.onclick = () => {
    cancel()
    weather.focus()
    change()
  }
  get('erode').onclick = () => {
    const before = world.snapshot()
    view.hydro.erode()
    change(before)
    sync()
  }
  // The weather menu owns outside-click and focus dismissal for its nested panels.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    const index = slots.findIndex((id) => !get(id).hidden)
    if (index >= 0) {
      show()
      get(buttons[index]).focus()
    } else if (mode) {
      cancel()
      weather.focus()
      change()
    }
  })
  function place(hit: Point | null) {
    if (!hit) return
    const { x, z } = hit
    const index = world.springs.findIndex((p) => Math.hypot(p.x - x, p.z - z) < 1.65)
    const before = world.snapshot()
    if (mode === 'spring') {
      if (world.springs.length >= 12) return ui.notify('Remove a spring before adding another.')
      if (world.e.sample(x, z) < Math.max(0, seaLevel(world)) + 0.11)
        return ui.notify('Choose dry land above the shore.')
      if (index >= 0) return ui.notify('Choose a spot farther from the existing spring.')
      world.springs = [...world.springs, hit]
    } else {
      if (index < 0) return ui.notify('Click one of the mint rings.')
      world.springs = world.springs.filter((_, i) => i !== index)
    }
    change(before)
    if (!world.springs.length) cancel()
  }
  function tick(dt: number, busy: boolean) {
    ambience.update(world.weather, view.weather.uniforms.night.value)
    if (!playing || busy || document.hidden) return false
    c.hour += dt * speed * 0.2
    if (c.hour >= 24) {
      c.hour -= 24
      nextDay()
    }
    lastSave += dt
    if (lastSave >= 8) {
      lastSave = 0
      change()
    }
    sync()
    return true
  }
  setPlaying(!reduced.matches)
  sync()
  return {
    closeTray: () => show(),
    cancel,
    pause,
    tick,
    place,
    get mode() {
      return mode
    },
    get playing() {
      return playing
    },
    reset() {
      cancel()
      setPlaying(!reduced.matches)
      lastMinute = ''
      sync()
    },
  }
}
