import type { World } from './world'
import type { createView } from './view'
import { createHorns } from './horns'
import type { makeFleet } from './fleet'
import './saga.css'

const duration = 28
export function createSaga(
  world: World,
  view: ReturnType<typeof createView>,
  done: () => void,
  notify: (s: string) => void,
) {
  const launch = document.querySelector<HTMLButtonElement>('#raid')!
  const dialog = document.createElement('dialog')
  dialog.id = 'saga'
  dialog.setAttribute('aria-label', 'Viking raid playback')
  dialog.innerHTML = `
    <header><div><small>Cornwall · A coastal legend</small><strong>Viking raid</strong></div>
      <button id="saga-exit">Return to island <kbd>Esc</kbd></button>
    </header>
    <footer>
      <button id="saga-pause">Pause</button>
      <button id="saga-replay">Replay</button>
      <input id="saga-progress" aria-label="Scene time" type="range" min="0" max="${duration}" step=".1" value="0">
      <time></time>
      <button id="saga-sound" aria-label="Horn calls" aria-pressed="true">Sound on</button>
    </footer>`
  document.body.append(dialog)
  const progress = dialog.querySelector('input')!
  const counter = dialog.querySelector('time')!
  const control = (id: string) => dialog.querySelector<HTMLButtonElement>('#saga-' + id)!
  const horns = createHorns()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let fleet: ReturnType<typeof makeFleet> | undefined
  let seconds = 0,
    paused = false,
    muted = false,
    invalid = true
  const invalidate = () => (invalid = true)
  window.addEventListener('resize', invalidate)
  function play(enabled: boolean) {
    paused = !enabled
    if (!paused && seconds >= duration) seconds = 0
    if (enabled && !muted) horns.start()
    else horns.silence()
    control('pause').textContent = paused ? 'Play' : 'Pause'
    invalid = true
  }
  control('pause').onclick = () => play(paused)
  control('replay').onclick = () => {
    seconds = 0
    play(true)
  }
  control('exit').onclick = () => dialog.close()
  control('sound').onclick = () => {
    muted = !muted
    control('sound').textContent = muted ? 'Sound off' : 'Sound on'
    control('sound').setAttribute('aria-pressed', String(!muted))
    if (!muted && !paused) horns.start()
    else horns.silence()
  }
  progress.oninput = () => {
    seconds = progress.valueAsNumber
    play(!paused && seconds < duration)
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (!dialog.open) return
      e.stopImmediatePropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        dialog.close()
      }
      if (e.key === ' ' && e.target === progress) {
        e.preventDefault()
        play(paused)
      }
    },
    true,
  )
  document.addEventListener('visibilitychange', () => {
    if (dialog.open && document.hidden) play(false)
  })
  dialog.onclose = () => {
    horns.silence()
    view.past(fleet!.group, false)
    done()
    launch.focus()
  }
  async function open() {
    if (dialog.open || launch.disabled) return
    launch.disabled = true
    try {
      if (!muted) horns.start()
      fleet ??= (await import('./fleet')).makeFleet(world)
      if (!fleet.scout()) {
        horns.silence()
        return notify('The fleet needs a stretch of dry coastline to land.')
      }
      view.past(fleet.group, true)
      dialog.showModal()
      seconds = 0
      play(true)
    } catch (error) {
      if (fleet) view.past(fleet.group, false)
      if (dialog.open) dialog.close()
      notify('Could not load the raid. Try reloading the island.')
      console.error(error)
    } finally {
      launch.disabled = false
    }
  }
  function frame(dt: number) {
    if (!dialog.open || !fleet) return false
    if (paused && !invalid) return true
    if (!paused) {
      const before = seconds
      seconds = Math.min(seconds + dt, duration)
      for (const [cue, hz] of [
        [0.42, 121],
        [2.1, 146],
        [8.2, 110],
        [13.8, 147],
        [21.6, 123],
      ]) {
        if (before < cue && seconds >= cue) horns.call(hz)
      }
      if (seconds >= duration) play(false)
    }
    progress.value = String(seconds)
    progress.style.setProperty('--fill', (100 * seconds) / duration + '%')
    counter.textContent = '0:' + String(Math.floor(seconds)).padStart(2, '0') + ' / 0:28'
    fleet.frame(seconds, reduced.matches)
    view.film(fleet.lens, seconds)
    invalid = false
    return true
  }
  return { launch, open, frame }
}
