import './style.css'
import { paintMap } from './library'
import { setupLibrary } from './savedIslands'
import { seedHighlight, suggestSeed } from './seeds'
import './islands.css'

const conditions = { clear: 'Clear', golden: 'Golden hour', mist: 'Mist', rain: 'Rain' } as const
const parts = {
  bridge: ['Bridge', 'Drag from bank to bank across water.'],
  pier: ['Pier', 'Drag from the shore out to sea.'],
  cabin: ['Cottage', 'Click flat land or drag to face the door.'],
  road: ['Road', 'Drag a route across dry land.'],
  farm: ['Farm', 'Plant on level ground. Crops grow with time.'],
  mill: ['Windmill', 'Choose a clear patch of land.'],
  village: ['Village', 'Place on open land. Play time to grow.'],
  castle: ['Castle', 'Choose a broad, level site.'],
  remove: ['Remove', 'Click a structure to remove it.'],
} as const
type Weather = keyof typeof conditions
type Part = keyof typeof parts

interface Actions {
  weather(value: Weather): void
  toolChange(): void
  closeTray(): void
  undo(): void
  redo(): void
  reset(): void
  generate(seed: number): void
  preview(seed: number): ImageData
  saveCopy(): Promise<void>
  openCopy(record: string): boolean
}

const paths = {
  Raise: 'M2 20 9 6l7 14H2Zm11-6 2-3 7 9h-6M16 6h6m-3-3v6',
  Lower: 'M2 5l7 14 7-14H2Zm11 6 2 3 7-9h-6M16 18h6',
  Smooth: 'M2 9c4 0 4-5 8-5s5 5 12 5M2 14c5 0 5-3 9-3s4 3 11 3M2 19h20',
  Sand: 'M2 20c3-1 6-9 10-9s5 5 10 9H2ZM9 17h.2m3.3-2h.2M5 10h.2M9 6h.2M14 4h.2M17 8h.2M20 12h.2',
  Water: 'M12 2C10 6 5 10 5 14a7 7 0 0 0 14 0c0-4-5-8-7-12ZM8.5 14.5c.25 1.7 1.2 2.7 2.5 3',
  Trees: 'M8 2 3 10h2.5L1 17h14l-4.5-7H13L8 2ZM8 17v4m7-11 2-3 4 6h-1.8L23 18h-5.5M17 18v3',
  Build: 'M3 10 12 3l9 7M5 9v11h14V9M10 20v-7h4v7M16 6V4h2v4',
  road: 'M4 21 9 3m6 0 5 18M12 4v2m0 4v3m0 4v4',
  farm: 'M12 22V9M5 8q7 0 7 7-7 0-7-7ZM19 3q0 7-7 7 0-7 7-7Zm0 10q0 7-7 7 0-7 7-7Z',
  mill: 'M9 13 7 21h10l-2-8M3 3l9 7-6-2zM21 17l-9-7 6 2zM19 1l-7 9 2-6zM5 19l7-9-2 6Z',
  village: 'M2 21V10l6-5 6 5v11H2Zm10-14 4-3 6 5v12h-8M6 21v-6h4v6m7-9h2',
  castle: 'M3 21V4h3v4h4V4h4v4h4V4h3v17H3Zm6 0v-5a3 3 0 0 1 6 0v5',
  bridge: 'M2 15Q12 7 22 15M2 11Q12 3 22 11M5 8v10m14-10v10M12 7v4M2 20q2-2 5 0t5 0 5 0 5 0',
  pier: 'M2 10h20v3H2zM5 7v3m7-3v3m7-3v3M5 13v6m7-6v4m7-4v6M2 20q2-2 5 0t5 0 5 0 5 0',
  cabin: 'M2 12 12 3l10 9M5 10v10h14V10M9 20v-6h6v6',
  remove: 'M4 6h16M7 6l1 15h8l1-15M9 6V3h6v3m-4 4v7m3-7v7',
  clear:
    'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  golden: 'M2 16h20M6 20h12M6 16a6 6 0 0 1 12 0M12 3v3M3 7l2 2m14 0 2-2',
  mist: 'M3 7h3a5 5 0 0 1 9.5-1A4 4 0 0 1 21 10M2 12h13m4 0h3M5 16h15M2 20h5m4 0h6',
  rain: 'M7 14H6a4 4 0 1 1 .5-8A6 6 0 0 1 18 8a3 3 0 0 1 0 6h-1M8 17l-1 3m6-6-2 7m6-4-1 3',
  chevron: 'm6 9 6 6 6-6',
  save: 'M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 0v6h9V3M7 21v-7h10v7',
  folder: 'M2 7V5a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Zm0 3h20',
  undo: 'M8 4 2.5 9 8 14M3 9h12a5.5 5.5 0 0 1 0 11h-5',
  redo: 'm16 4 5.5 5-5.5 5M21 9H9a5.5 5.5 0 0 0 0 11h5',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  shrink: 'M4 9h5V4m6 0v5h5M9 20v-5H4m11 5v-5h5',
  plus: 'M12 4v16M4 12h16',
  restore: 'M3.5 4v5.5H9M4 9a8 8 0 1 1 .5 7',
  close: 'M6 6l12 12m0-12L6 18',
  help: 'M8.3 8.5C8.3 3 16 3 16 8c0 3-4 3-4 6M12 18.4v.1',
  erase: 'M7 20 2 15 14 3l7 7-10 10H7ZM7 10l7 7m-4 3h12',
  random: 'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3.5-1.5 4.5-3M14 8c1-1 2-2 4-2h3m-3-3 3 3-3 3',
}

const tools = ['Raise', 'Lower', 'Smooth', 'Sand', 'Water', 'Trees', 'Build'] as const
const hints = [
  'Raise terrain',
  'Lower terrain',
  'Level to starting height',
  'Paint sand',
  'Carve a channel',
  'Plant pines',
  'Build structures',
]

function icon(name: keyof typeof paths) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
}

function slider(id: string, label: string, min: number, max: number, step: number, value: number) {
  return `<div class="control"><label for="${id}">${label}</label>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}">
    <span id="${id}-value" aria-hidden="true"></span></div>`
}

function markup() {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform)
  const undo = mac ? '⌘ Z' : 'Ctrl Z'
  const save = mac ? '⌘ S' : 'Ctrl S'
  const redo = mac ? '⇧ ⌘ Z' : 'Ctrl Shift Z'
  return `
    <div class="brand"><div>Crown &amp; Cove<small>Cornwall · 1860</small></div></div>
    <div class="scene-actions" role="group" aria-label="Scene controls">
      <div class="weather-control">
        <button id="weather" class="panel" aria-controls="conditions" aria-expanded="false" data-tip="Weather and island settings"></button>
        <div class="panel" role="group" id="conditions" aria-label="Island settings" hidden>
          <div class="skies" role="group" aria-label="Weather">
          ${(Object.keys(conditions) as Weather[])
            .map((value) => `<button data-weather="${value}">${icon(value)}${conditions[value]}</button>`)
            .join('')}
          </div>
        </div>
      </div>
      <div class="panel history">
        <button id="undo" aria-label="Undo" data-tip="Undo · ${undo}" disabled>${icon('undo')}</button>
        <button id="redo" aria-label="Redo" data-tip="Redo · ${redo}" disabled>${icon('redo')}</button>
        <button id="help" aria-label="Controls and shortcuts" data-tip="Controls · ?" aria-haspopup="dialog">${icon('help')}</button>
        <button id="fullscreen" aria-label="Full screen" data-tip="Full screen">${icon('expand')}</button>
      </div>
      <div class="panel save-actions">
        <button id="save" aria-label="Save island" aria-keyshortcuts="Control+s Meta+s" data-tip="Save a copy · ${save}">${icon('save')}<span>Save</span></button>
        <button id="saved" aria-label="Saved islands" data-tip="Saved islands" aria-haspopup="dialog" aria-controls="library">${icon('folder')}</button>
      </div>
      <button class="panel" id="new" aria-label="New island" data-tip="New island" aria-haspopup="dialog">
        ${icon('plus')}<span>New island</span>
      </button>
    </div>
    <button class="panel" id="reset" aria-label="Reset camera and face north" data-tip="Reset camera · R">
      <svg viewBox="-32 -32 64 64" aria-hidden="true">
        <circle r="30" fill="none" stroke="currentColor" opacity=".55"/>
        <path d="M-30 0h4m52 0h4M0 26v4" stroke="currentColor" stroke-width="1.6"/>
        <g id="needle"><text text-anchor="middle" y="-18" fill="currentColor">N</text>
          <path d="M-5 0 0-15 5 0 0 16Z" fill="#ff846d"/>
          <path d="M-5 0 0 16 5 0Z" fill="#f9f8eb"/>
        </g>
      </svg>
    </button>
    <aside class="editor" aria-label="Island tools">
      <div class="dock">
        <div class="tools panel" role="group" aria-label="Terrain tools">
          ${tools
            .map(
              (
                tool,
                i,
              ) => `<button data-tool="${i}" aria-pressed="${i === 0}" aria-keyshortcuts="${i + 1}" aria-controls="tool-settings" aria-expanded="false"
             data-tip="${hints[i]} · ${i + 1}">${icon(tool)}${tool}</button>`,
            )
            .join('')}
        </div>
        <div id="tool-settings" class="settings panel" role="group" aria-labelledby="tool-name" hidden>
          <div class="tool-heading">
            <span id="tool-name"></span>
            <button id="close-settings" aria-label="Close tool settings">${icon('close')}</button>
          </div>
          <div class="sliders">
            <div id="tree-mode" role="group" aria-label="Tree mode" hidden>
              <button id="plant" aria-pressed="true">${icon('Trees')}Plant</button>
              <button id="erase" aria-pressed="false" data-tip="Erase trees · E">${icon('erase')}Erase</button>
            </div>
            ${slider('radius', 'Size', 1, 9, 0.1, 3.5)}
            ${slider('strength', 'Strength', 1, 100, 1, 65)}
            <button id="brush-reset" aria-label="Reset brush settings" title="Reset brush settings">${icon('restore')}</button>
          </div>
          <div id="parts" role="group" aria-label="Structures" hidden>
          ${(Object.keys(parts) as Part[])
            .map(
              (value) =>
                `<button data-part="${value}" aria-pressed="${value === 'bridge'}">${icon(value)}${parts[value][0]}</button>`,
            )
            .join('')}
        </div>
          <div id="guidance" role="status" hidden></div>
        </div>
      </div>
    </aside>
    <div id="toast" role="status"></div>
    <dialog aria-labelledby="new-title" id="island-dialog">
      <form id="island-form">
        <h2 id="new-title">New island</h2>
        <p>Creating an island replaces your autosave. Saved copies stay in the folder.</p>
        <div class="seed-preview">
          <canvas id="seed-map" aria-hidden="true"></canvas>
          <span id="highlight" role="status"></span>
        </div>
        <label for="seed">Island seed</label>
        <div class="seed-field">
          <input type="number" id="seed" min="1" max="999999" inputmode="numeric" required autofocus>
          <button id="random" type="button" aria-label="Random seed" data-tip="Random seed">${icon('random')}</button>
        </div>
        <small>Current seed <strong id="current-seed"></strong></small>
        <div class="dialog-actions"><button id="cancel" type="button">Cancel</button><button class="primary">Create island</button></div>
      </form>
    </dialog>
    <dialog id="library" aria-labelledby="library-title">
      <header><h2 id="library-title">Saved islands</h2>
        <button id="library-close" aria-label="Close saved islands" autofocus>${icon('close')}</button>
      </header>
      <p>Copies saved in this browser, newest first.</p>
      <div id="library-status" role="status"></div>
      <ul id="saved-list"></ul>
      <template id="copy-template">
        <li>
          <button class="open-copy"><canvas aria-hidden="true"></canvas>
            <span><b></b><small></small></span>
          </button>
          <button class="delete-copy">${icon('remove')}</button>
        </li>
      </template>
    </dialog>
    <dialog id="copy-dialog" aria-labelledby="copy-title" aria-describedby="copy-note">
      <h2 id="copy-title"></h2>
      <p id="copy-note"></p>
      <div role="alert" id="copy-error"></div>
      <div class="dialog-actions">
        <button id="copy-cancel" autofocus>Cancel</button>
        <button class="primary" id="copy-confirm"></button>
      </div>
    </dialog>
    <dialog aria-labelledby="help-title" id="help-dialog">
      <h2 id="help-title">Controls</h2>
      <dl>
        <dt>Apply brush</dt><dd>Left drag</dd>
        <dt>Move brush</dt><dd>W A S D on canvas</dd>
        <dt>Apply at cursor</dt><dd>Space on canvas</dd>
        <dt>Orbit</dt><dd>Right drag or arrows</dd>
        <dt>Zoom</dt><dd>Wheel or + / −</dd>
        <dt>Reset camera</dt><dd>R</dd>
        <dt>Tools</dt><dd>1 – 7</dd>
        <dt>Close panel</dt><dd>Esc</dd>
        <dt>Time, sound &amp; rivers</dt><dd>Weather menu</dd>
        <dt>Brush size</dt><dd>[ &nbsp; ]</dd>
        <dt>Erase trees</dt><dd>E</dd>
        <dt>Save a copy</dt><dd>${save}</dd>
        <dt>Undo</dt><dd>${undo}</dd>
        <dt>Redo</dt><dd>${redo}</dd>
      </dl>
      <form method="dialog" class="dialog-actions"><button class="primary">Done</button></form>
    </dialog>`
}

export function setupUI(actions: Actions, seed: number) {
  const root = document.getElementById('ui')!
  root.innerHTML = markup()
  root.querySelector('.brand')!.prepend(document.querySelector('#mark svg')!.cloneNode(true))
  const get = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as T
  const toolButtons = root.querySelectorAll<HTMLButtonElement>('[data-tool]')
  const weather = get('weather')
  const menu = get<HTMLElement>('conditions')
  const options = Array.from(menu.querySelectorAll<HTMLButtonElement>('[data-weather]'))
  const partButtons = root.querySelectorAll<HTMLButtonElement>('[data-part]')
  const editor = root.querySelector<HTMLElement>('.editor')!
  const settings = get<HTMLElement>('tool-settings')
  const sliders = root.querySelector<HTMLElement>('.sliders')!
  const guidance = get<HTMLElement>('guidance')
  const island = get<HTMLDialogElement>('island-dialog')
  const help = get<HTMLDialogElement>('help-dialog')
  const input = get<HTMLInputElement>('seed')
  const radius = get<HTMLInputElement>('radius')
  const strength = get<HTMLInputElement>('strength')
  const needle = root.querySelector<SVGGElement>('#needle')!
  const toast = get<HTMLElement>('toast')
  let hideMessage = 0
  let saveWarning = ''
  let heading = NaN
  let smoothStrength = '100'
  let brushStrength = strength.defaultValue

  const ui = {
    tool: 0,
    select,
    highlightTool,
    openWeather,
    radius: 3.5,
    strength: 0.65,
    erase: false,
    part: 'bridge' as Part,
    setWeather(value: Weather) {
      weather.innerHTML = `${icon(value)}<span>${conditions[value]}</span>${icon('chevron')}`
      weather.setAttribute('aria-label', 'Weather and island settings, ' + conditions[value])
      options.forEach((option) =>
        option.setAttribute('aria-pressed', String(option.dataset.weather === value)),
      )
    },
    history(canUndo: boolean, canRedo: boolean) {
      get('undo').disabled = !canUndo
      get('redo').disabled = !canRedo
    },
    compass(yawRadians: number) {
      if (heading === yawRadians) return
      heading = yawRadians
      needle.setAttribute('transform', `rotate(${(yawRadians * 180) / Math.PI})`)
    },
    saveStatus(message: string) {
      if (saveWarning === message) return
      const showingWarning = toast.textContent === saveWarning
      saveWarning = message
      if (showingWarning || message) {
        clearTimeout(hideMessage)
        toast.textContent = saveWarning
      }
    },
    notify(message: string) {
      clearTimeout(hideMessage)
      toast.textContent = message
      hideMessage = window.setTimeout(() => {
        toast.textContent = saveWarning
      }, 3200)
    },
    setSeed(value: number) {
      seed = value
      get<HTMLElement>('current-seed').textContent = String(value)
    },
  }
  ui.setSeed(seed)
  ui.setWeather('clear')

  function openWeather(open: boolean) {
    if (open && !menu.hidden) return
    if (!open && menu.hidden) return
    menu.hidden = !open
    weather.setAttribute('aria-expanded', String(open))
    if (open) {
      menu.scrollTop = 0
      options.find((option) => option.getAttribute('aria-pressed') === 'true')?.focus({ preventScroll: true })
    } else actions.closeTray()
  }
  weather.onclick = () => openWeather(menu.hidden)
  options.forEach((option) => {
    option.onclick = () => {
      const value = option.dataset.weather as Weather
      ui.setWeather(value)
      openWeather(false)
      weather.focus()
      actions.weather(value)
    }
  })
  weather.parentElement!.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      if (menu.querySelector('.tray:not([hidden])')) return
      event.stopPropagation()
      openWeather(false)
      weather.focus()
    }
    if (!event.key.startsWith('Arrow')) return
    event.stopPropagation()
    // Keep native range keys in the expanded time and water panels.
    const index = options.indexOf(event.target as HTMLButtonElement)
    if (event.target !== weather && index === -1) return
    event.preventDefault()
    if (menu.hidden) return openWeather(true)
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
    const next = horizontal ? index ^ 1 : (index + 2) % options.length
    options[index === -1 ? 0 : next].focus()
  })
  function dismissPanels(event: Event) {
    if (!settings.hidden && !editor.contains(event.target as Node)) {
      showSettings(false)
    }
    if (menu.hidden || weather.parentElement!.contains(event.target as Node)) return
    openWeather(false)
    // Dismissing the menu on open water should never leave a brush mark.
    if (event.type === 'pointerdown' && event.target === document.getElementById('scene')) {
      event.preventDefault()
      event.stopPropagation()
      weather.focus()
    }
  }
  document.addEventListener('pointerdown', dismissPanels, true)
  document.addEventListener('focusin', dismissPanels)

  function updateGuide() {
    guidance.textContent = parts[ui.part][1]
    partButtons.forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.part === ui.part)),
    )
  }
  partButtons.forEach((button) => {
    button.onclick = () => {
      ui.part = button.dataset.part as Part
      updateGuide()
      actions.toolChange()
    }
  })

  function highlightTool(enabled: boolean) {
    toolButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(enabled && i === ui.tool)))
  }

  function showSettings(open: boolean) {
    settings.hidden = !open
    toolButtons.forEach((button, i) => button.setAttribute('aria-expanded', String(open && i === ui.tool)))
    if (!open) return
    get<HTMLElement>('tool-name').textContent = tools[ui.tool]
    settings.style.setProperty('--anchor', ((ui.tool + 0.5) / tools.length) * 100 + '%')
  }
  function closeSettings() {
    showSettings(false)
    if (document.activeElement !== document.getElementById('scene')) {
      toolButtons[ui.tool].focus({ preventScroll: true })
    }
  }
  get('close-settings').onclick = closeSettings

  function select(index: number, erase = false) {
    openWeather(false)
    if (ui.tool === 2) smoothStrength = strength.value
    else brushStrength = strength.value
    strength.value = index === 2 ? smoothStrength : brushStrength
    readSliders()
    ui.tool = index
    if (ui.erase !== erase) {
      const tree = toolButtons[5]
      tree.innerHTML = erase ? icon('erase') + 'Erase' : icon('Trees') + 'Trees'
      tree.setAttribute('aria-label', erase ? 'Erase trees' : 'Trees')
      tree.dataset.tip = erase ? 'Erase trees · E' : hints[5] + ' · 6'
    }
    ui.erase = erase
    get('parts').hidden = index !== 6
    guidance.hidden = index !== 6 && index !== 2
    if (index === 2) guidance.textContent = 'Drag to level the ground at the height where you start.'
    sliders.hidden = index === 6
    if (index === 6) updateGuide()
    get('tree-mode').hidden = index !== 5
    get('plant').setAttribute('aria-pressed', String(!erase))
    get('erase').setAttribute('aria-pressed', String(erase))
    highlightTool(true)
    showSettings(true)
    actions.toolChange()
  }

  function readSliders() {
    ui.radius = radius.valueAsNumber
    ui.strength = strength.valueAsNumber / 100
    for (const slider of [radius, strength]) {
      const value = slider === radius ? ui.radius.toFixed(1) + ' m' : strength.value + '%'
      slider.setAttribute('aria-valuetext', value)
      get<HTMLElement>(slider.id + '-value').textContent = value
      const fill = (slider.valueAsNumber - Number(slider.min)) / (Number(slider.max) - Number(slider.min))
      slider.style.setProperty('--fill', fill * 100 + '%')
    }
  }
  radius.oninput = strength.oninput = readSliders
  readSliders()
  toolButtons.forEach((button, i) => {
    button.onclick = () => {
      if (i === ui.tool && !settings.hidden) return closeSettings()
      select(i, i === ui.tool && ui.erase)
    }
    button.onkeydown = (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        event.stopPropagation()
        showSettings(false)
        const direction = event.key === 'ArrowDown' ? 1 : -1
        toolButtons[(i + direction + tools.length) % tools.length].focus()
        return
      }
      if (
        event.key === 'ArrowRight' ||
        (event.key === 'Tab' && !event.shiftKey && i === ui.tool && !settings.hidden)
      ) {
        event.preventDefault()
        event.stopPropagation()
        if (i !== ui.tool || settings.hidden) select(i, i === ui.tool && ui.erase)
        if (i === 6) get('parts').querySelector<HTMLButtonElement>('[aria-pressed=true]')!.focus()
        else if (i === 5) get(ui.erase ? 'erase' : 'plant').focus()
        else radius.focus()
      }
    }
  })
  get('brush-reset').onclick = () => {
    radius.value = radius.defaultValue
    strength.value = ui.tool === 2 ? '100' : strength.defaultValue
    readSliders()
  }
  get('plant').onclick = () => select(5)
  get('erase').onclick = () => select(5, true)
  get('undo').onclick = () => actions.undo()
  get('redo').onclick = () => actions.redo()
  get('reset').onclick = () => actions.reset()
  get('help').onclick = () => help.showModal()
  const fullscreen = get('fullscreen')
  fullscreen.hidden = !document.fullscreenEnabled
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      ui.notify('Full screen is unavailable in this browser.')
    }
  }
  document.addEventListener('fullscreenchange', () => {
    const active = !!document.fullscreenElement
    fullscreen.innerHTML = icon(active ? 'shrink' : 'expand')
    fullscreen.dataset.tip = active ? 'Exit full screen' : 'Full screen'
    fullscreen.setAttribute('aria-label', fullscreen.dataset.tip)
  })

  function resetTools() {
    select(0)
    showSettings(false)
  }
  setupLibrary(actions, ui.notify, resetTools)
  const map = get<HTMLCanvasElement>('seed-map')
  const highlight = get<HTMLElement>('highlight')
  function preview() {
    const value = input.valueAsNumber
    map.hidden = !input.validity.valid
    if (map.hidden) {
      highlight.textContent = 'Enter a seed from 1 to 999999'
      return
    }
    paintMap(map, actions.preview(value))
    highlight.textContent = value === 2471 ? 'Castle island' : seedHighlight(value) || 'Custom island'
  }
  input.oninput = preview
  function randomize() {
    input.value = String(suggestSeed(seed))
    preview()
  }
  get('new').onclick = () => {
    randomize()
    island.showModal()
    input.select()
  }
  get('random').onclick = randomize
  get('cancel').onclick = () => island.close()
  get<HTMLFormElement>('island-form').onsubmit = (event) => {
    event.preventDefault()
    if (!input.reportValidity()) return
    island.close()
    actions.generate(input.valueAsNumber)
    resetTools()
  }
  window.addEventListener('keydown', (event) => {
    if (
      root.inert ||
      document.body.dataset.immersive ||
      root.querySelector('dialog[open]') ||
      event.defaultPrevented ||
      event.altKey
    )
      return
    if (event.key === 'Escape' && !settings.hidden) {
      closeSettings()
      return
    }
    const key = event.key.toLowerCase()
    if (event.ctrlKey || event.metaKey) {
      if (key === 's' && !event.shiftKey) {
        event.preventDefault()
        if (!event.repeat) get('save').click()
      } else if (key === 'z' || key === 'y') {
        event.preventDefault()
        get(event.shiftKey || key === 'y' ? 'redo' : 'undo').click()
      }
    } else if (/^[1-7]$/.test(key)) {
      select(Number(key) - 1)
    } else if (key === '[' || key === ']') {
      if (key === '[') radius.stepDown(5)
      else radius.stepUp(5)
      readSliders()
    } else if (!event.repeat) {
      if (key === 'e') select(5, !ui.erase)
      if (key === 'r') actions.reset()
      if (key === '?') help.showModal()
    }
  })
  return ui
}
