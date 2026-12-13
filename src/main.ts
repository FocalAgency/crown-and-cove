import { islandMap, saveCopy } from './library'
import { seaLevel } from './simulation'
import { drawChart } from './chart'
import { loadModels, ModelLoadError } from './models'
import { controls } from './controls'
import { createBuilder } from './build'
import { maintainSites } from './placement'
import type { Snapshot } from './world'
import { createWorld } from './world'
import { createView } from './view'
import { setupUI } from './ui'

async function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('#scene')!
  let launched = false
  const launch = document.querySelector<HTMLButtonElement>('#start-game')!
  const cover = document.querySelector<HTMLElement>('#cover')!
  const retry = document.querySelector<HTMLButtonElement>('#retry')!
  retry.onclick = () => location.reload()
  window.addEventListener(
    'keydown',
    (event) => {
      if (!launched) {
        event.stopImmediatePropagation()
        if (event.key === 'Enter') {
          event.preventDefault()
          if (retry.hidden) enter()
          else retry.click()
        }
      }
    },
    true,
  )
  const loading = document.querySelector('progress')!
  const stage = document.querySelector<HTMLElement>('#loading-stage')!
  stage.textContent = 'Loading terrain and models'
  loading.value = 1
  const chart = document.querySelector<HTMLCanvasElement>('#chart')!
  const terrain = createWorld().then((world) => {
    if (document.visibilityState === 'visible') drawChart(chart, world)
    return world
  })
  const [world, models] = await Promise.all([terrain, loadModels()])
  stage.textContent = 'Preparing textures'
  loading.value = 2
  await new Promise(requestAnimationFrame)
  maintainSites(world)
  const view = createView(canvas, world, models)
  const ui = setupUI(
    {
      undo: () => travel(false),
      redo: () => travel(true),
      reset,
      generate,
      preview(seed) {
        return islandMap(world.preview(seed), seaLevel(world))
      },
      async saveCopy() {
        finish()
        modified = true
        const record = save()
        if (!record) return
        await saveCopy(record, {
          time: Date.now(),
          seed: world.seed,
          season: world.climate.season,
          map: islandMap(world.h, seaLevel(world), true),
        })
        ui.notify('Saved to this browser. Open the folder to see your islands.')
      },
      openCopy(record) {
        finish()
        if (!world.openCopy(record)) return false
        clearTimeout(pendingSave)
        modified = false
        ui.saveStatus('')
        ui.setWeather(world.weather)
        view.weather.set(world.weather)
        syncIsland()
        view.sync(true)
        ui.history(false, false)
        return true
      },
      closeTray: () => sim.closeTray(),
      toolChange() {
        sim.cancel()
        builder.clear()
        dirty = true
      },
      weather(name) {
        world.weather = name
        view.weather.set(name)
        modified = dirty = true
        save()
      },
    },
    world.seed,
  )
  view.resize()
  ui.setWeather(world.weather)
  const builder = createBuilder(world, view, ui)
  let construction: Snapshot | null = null
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let dirty = true,
    pendingSave = 0,
    modified = false
  type Point = { x: number; z: number }
  let stroke: {
    before: Snapshot
    tool: number
    radius: number
    strength: number
    last: Point | null
  } | null = null
  let active = -1,
    orbiting = false,
    x = 0,
    y = 0,
    hover = false
  let lastFrame = performance.now(),
    lastStamp = 0
  const sim = controls(world, view, ui, (before) => {
    if (!launched) return
    if (before) {
      maintainSites(world)
      if (world.commit(before)) {
        refresh()
        return
      }
    }
    modified = dirty = true
    clearTimeout(pendingSave)
    pendingSave = window.setTimeout(save, 200)
  })
  function save() {
    clearTimeout(pendingSave)
    if (!launched || !modified || stroke) return
    try {
      const status = world.save()
      if (status === 'conflict') {
        ui.saveStatus('Island changed in another tab. Changes here are unsaved. Reload to continue.')
        return
      }
      if (status === 'recovery') {
        ui.saveStatus(world.warning)
        return
      }
      ui.saveStatus('')
      modified = false
      return status.record
    } catch {
      ui.saveStatus('Could not save. Check available browser storage.')
    }
  }
  function refresh() {
    view.sync(true)
    ui.history(world.canUndo, world.canRedo)
    modified = dirty = true
    clearTimeout(pendingSave)
    pendingSave = window.setTimeout(save, 240)
  }
  function reset() {
    finish()
    view.reset()
    ui.compass(0)
    dirty = true
  }
  function generate(seed: number) {
    finish()
    world.generate(seed)
    syncIsland()
    refresh()
  }
  function syncIsland() {
    sim.reset()
    maintainSites(world)
    ui.setSeed(world.seed)
    reset()
  }
  function travel(forward: boolean) {
    finish()
    if (world.travel(forward)) refresh()
  }
  function preview() {
    const hit = hover && !orbiting ? (stroke?.last ?? view.pick(x, y)) : null
    view.cursor.z = -10
    if (sim.mode) {
      if (hit) view.cursor.set(hit.x, hit.z, 0.72)
      view.ink.set(0.56, 1, 0.89)
      return
    }
    if (ui.tool === 6) {
      builder.preview(hit)
      return
    }
    if (hit) view.cursor.set(hit.x, hit.z, ui.radius)
    else view.cursor.z = -10
    if (ui.erase) view.ink.set(1, 0.47, 0.35)
    else view.ink.set(0.89, 1, 0.94)
    return hit
  }
  function apply(first = false, moved = false) {
    if (!stroke) return
    const hit = moved || first ? view.pick(x, y) : stroke.last
    if (!hit) {
      stroke.last = null
      return
    }
    const s = stroke
    const prev = s.last ?? hit
    const dist = Math.hypot(hit.x - prev.x, hit.z - prev.z)
    const now = performance.now()
    const dt = Math.min(0.08, (now - lastStamp) / 1000)
    const steps = Math.max(1, Math.ceil(dist / (s.radius * 0.19)))
    let dose = Math.max(first ? 0.73 : 0, (dt * 5.6) / steps, (dist / (steps * s.radius)) * 1.22) * s.strength
    if (s.tool === 2) dose = s.strength
    if (s.tool === 3) dose *= 2.5
    if (s.tool === 4) dose = Math.max(dose, s.strength * 0.8)
    if (s.tool === 5) dose = Math.max(dose, s.strength * 0.45)
    for (let i = 1; i <= steps; i++) {
      const f = i / steps
      world.e.brush(s.tool, prev.x + (hit.x - prev.x) * f, prev.z + (hit.z - prev.z) * f, s.radius, dose)
    }
    s.last = hit
    lastStamp = now
    dirty = true
  }
  function startAction() {
    if (sim.mode) {
      sim.place(view.pick(x, y))
      dirty = true
      return
    }
    if (ui.tool === 6) {
      construction = world.snapshot()
      builder.begin(view.pick(x, y))
    } else {
      world.e.beginStroke()
      stroke = {
        before: world.snapshot(),
        tool: ui.erase ? 6 : ui.tool,
        radius: ui.radius,
        strength: ui.strength,
        last: null,
      }
      apply(true)
    }
  }
  function finish(complete = false) {
    if (active === -1) return
    if (active >= 0 && canvas.hasPointerCapture(active)) canvas.releasePointerCapture(active)
    active = -1
    orbiting = false
    canvas.style.cursor = ''
    if (stroke) world.e.endStroke()
    const before =
      stroke?.before ?? (construction && complete && builder.place(view.pick(x, y)) ? construction : null)
    if (before) {
      const lost = maintainSites(world)
      if (lost) ui.notify('Terrain changed under a structure. Undo to restore it.')
      if (world.commit(before)) refresh()
    }
    construction = null
    builder.clear()
    clearTimeout(pendingSave)
    stroke = null
    if (modified) pendingSave = window.setTimeout(save, 240)
    dirty = true
  }
  canvas.oncontextmenu = (event) => event.preventDefault()
  canvas.onpointerdown = (event) => {
    if (
      event.defaultPrevented ||
      active !== -1 ||
      event.pointerType === 'touch' ||
      ![0, 2].includes(event.button)
    )
      return
    event.preventDefault()
    canvas.focus({ preventScroll: true })
    active = event.pointerId
    canvas.setPointerCapture(active)
    x = event.clientX
    y = event.clientY
    hover = true
    orbiting = event.button === 2
    if (orbiting) canvas.style.cursor = 'grabbing'
    else startAction()
    dirty = true
  }
  canvas.onpointermove = (event) => {
    if (active !== -1 && active !== event.pointerId) return
    if (orbiting) ui.compass(view.orbit(event.clientX - x, event.clientY - y))
    const moved = x !== event.clientX || y !== event.clientY
    x = event.clientX
    y = event.clientY
    hover = true
    if (stroke && moved) apply(false, true)
    dirty = true
  }
  canvas.onpointerup = (event) => {
    if (active !== event.pointerId) return
    if (stroke && (x !== event.clientX || y !== event.clientY)) {
      x = event.clientX
      y = event.clientY
      apply(false, true)
    }
    x = event.clientX
    y = event.clientY
    finish(true)
  }
  canvas.onpointercancel = canvas.onlostpointercapture = (event) => {
    if (event.pointerId === active) finish()
  }
  canvas.onpointerleave = () => {
    hover = false
    dirty = true
  }
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      if (active === -1)
        view.magnify(
          Math.exp(-event.deltaY * (event.deltaMode ? 0.035 : 0.0016)),
          event.clientX,
          event.clientY,
        )
      dirty = true
    },
    { passive: false },
  )
  canvas.addEventListener('webglcontextrestored', () => {
    view.sync(true)
    dirty = true
  })
  window.addEventListener(
    'keydown',
    (event) => {
      if (construction && event.key === 'Escape') {
        finish()
        return
      }
      if (active !== -1 && event.key !== 'Tab' && !event.metaKey && !event.ctrlKey) event.preventDefault()
    },
    true,
  )
  window.addEventListener('blur', () => finish())
  function flushEdits() {
    if (!launched) return
    if (sim.playing) modified = true
    finish()
    save()
  }
  window.addEventListener('pagehide', flushEdits)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushEdits()
  })
  window.addEventListener('resize', () => {
    view.resize()
    dirty = true
  })
  window.addEventListener('keydown', (event) => {
    dirty = true
    if (event.target === canvas && (active === -1 || active === -2) && !event.metaKey && !event.ctrlKey) {
      if (!hover) {
        x = view.centerX()
        y = view.centerY()
      }
      if (['w', 'a', 's', 'd'].includes(event.key.toLowerCase())) {
        hover = true
        const key = event.key.toLowerCase()
        x = Math.max(0, Math.min(innerWidth, x + (key === 'a' ? -10 : key === 'd' ? 10 : 0)))
        y = Math.max(0, Math.min(innerHeight, y + (key === 'w' ? -10 : key === 's' ? 10 : 0)))
        if (stroke) apply(false, true)
      }
      if (event.code === 'Space' && active === -1) {
        event.preventDefault()
        hover = true
        active = -2
        startAction()
      }
    }
    if (
      active !== -1 ||
      document.querySelector('dialog[open]') ||
      event.target instanceof HTMLInputElement ||
      event.metaKey ||
      event.ctrlKey
    )
      return
    const key = event.key
    if (key === '+' || key === '=') view.magnify(1.15)
    if (key === '-') view.magnify(1 / 1.15)
    if (key.startsWith('Arrow')) {
      event.preventDefault()
      ui.compass(
        view.orbit(
          key === 'ArrowLeft' ? -15 : key === 'ArrowRight' ? 15 : 0,
          key === 'ArrowUp' ? 12 : key === 'ArrowDown' ? -12 : 0,
        ),
      )
    }
  })
  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space' && active === -2) finish(true)
  })
  canvas.addEventListener('blur', () => {
    if (active === -2) finish()
  })
  reduced.addEventListener('change', () => {
    dirty = true
  })
  let prev = performance.now()
  function frame(now: number) {
    const dt = Math.min(0.1, Math.max(0, now - prev) / 1000)
    prev = now
    if (launched && sim.tick(dt, active !== -1 || !!document.querySelector('dialog[open]'))) dirty = true
    if (stroke && now - lastStamp > 12) apply()
    if (stroke && dirty) view.sync(false)
    if (dirty || (!reduced.matches && now - lastFrame >= 15)) {
      preview()
      view.render(reduced.matches ? 0 : now * 0.001)
      lastFrame = now
      dirty = false
    }
    requestAnimationFrame(frame)
  }
  launch.querySelector('span')!.textContent = world.hasSave ? 'Continue island' : 'Start creating'
  function enter() {
    if (launched || launch.disabled) return
    launched = true
    document.body.classList.remove('intro')
    cover.remove()
    canvas.inert = false
    document.querySelector<HTMLElement>('#ui')!.inert = false
    view.resize()
    dirty = true
    if (world.warning) ui.saveStatus(world.warning)
  }
  launch.onclick = enter
  stage.textContent = 'Lighting the coast'
  loading.value = 3
  await new Promise(requestAnimationFrame)
  await view.prepare()
  stage.textContent = 'Drawing the island'
  loading.value = 4
  ui.history(false, false)
  // Render the actual scene while the cover still owns input. Only offer
  // Start after the browser has had a chance to present that first frame.
  await new Promise(requestAnimationFrame)
  frame(performance.now())
  requestAnimationFrame(() => {
    const atlas = document.getElementById('atlas')!
    if (reduced.matches) atlas.remove()
    else {
      atlas.addEventListener('transitionend', () => atlas.remove(), { once: true })
      atlas.classList.add('revealed')
    }
    loading.value = loading.max
    stage.parentElement!.hidden = true
    launch.disabled = false
    launch.hidden = false
    document.querySelector<HTMLElement>('#entry-hint')!.hidden = false
  })
}
start().catch((error) => {
  console.error(error)
  document.querySelector('progress')?.remove()
  document.querySelector<HTMLButtonElement>('#retry')!.hidden = false
  document.querySelector('#loading-stage')!.textContent =
    error instanceof ModelLoadError
      ? 'The island models could not load. Check your connection and try again.'
      : 'Crown & Cove could not start. Enable WebGL 2 and reload the page.'
})
