import type { Weather } from './weather'

// One lazy graph, including a shared stereo noise bed. Closing the sound control
// suspends the whole graph and its clock, so no calls accumulate while muted.
export function createAmbience() {
  let context: AudioContext | undefined
  let master: GainNode, swell: GainNode, surf: GainNode, wind: GainNode, rain: GainNode
  let weather: Weather = 'clear',
    night = 0,
    enabled = false,
    revision = 0
  let nextMix = 0,
    nextCall = 0

  function setup(c: AudioContext) {
    master = c.createGain()
    master.gain.value = 0
    master.connect(c.destination)
    const bed = c.createBuffer(2, c.sampleRate * 8, c.sampleRate)
    const left = bed.getChannelData(0),
      right = bed.getChannelData(1)
    // Partially correlated channels keep the bass centred when folded to mono.
    for (let i = 0; i < bed.length; i++) {
      const centre = Math.random() - 0.5
      left[i] = centre + Math.random() - 0.5
      right[i] = centre + Math.random() - 0.5
    }
    function layer(low: number, high: number, offset: number) {
      const src = c.createBufferSource(),
        gain = c.createGain()
      const hp = c.createBiquadFilter(),
        lp = c.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = low
      lp.type = 'lowpass'
      lp.frequency.value = high
      hp.Q.value = lp.Q.value = -3
      src.buffer = bed
      src.loop = true
      gain.gain.value = 0
      src.connect(hp).connect(lp).connect(gain).connect(master)
      src.start(0, offset)
      return gain
    }
    swell = layer(42, 174, 0)
    surf = layer(185, 1040, 1.83)
    wind = layer(94, 339, 3.4)
    rain = layer(650, 2610, 5.92)
    nextCall = c.currentTime + 6 + Math.random() * 5
  }

  async function toggle() {
    const request = ++revision
    if (!context || context.state === 'closed') {
      enabled = false
      context = new AudioContext()
      setup(context)
    }
    const c = context
    enabled = !enabled
    if (!enabled) {
      master.gain.setTargetAtTime(0, c.currentTime, 0.006)
      await new Promise((resolve) => setTimeout(resolve, 42))
      if (request === revision) await c.suspend()
    } else {
      // Resume in the click handler, before yielding the browser gesture.
      try {
        await c.resume()
        if (request === revision) {
          mix(c)
          master.gain.setTargetAtTime(Math.sqrt(c.sampleRate / 48000), c.currentTime, 0.045)
        }
      } catch (error) {
        if (request === revision) enabled = false
        throw error
      }
    }
    return enabled
  }

  function gull(c: AudioContext, t: number) {
    const pitch = 740 + Math.random() * 130
    const count = Math.random() < 0.6 ? 2 : 1
    for (let i = 0; i < count; i++) {
      const start = t + i * 0.52,
        duration = i ? 0.27 : 0.44
      const osc = c.createOscillator(),
        g = c.createGain()
      const key = pitch * (1 - 0.11 * i)
      osc.frequency.setValueAtTime(key * 0.84, start)
      osc.frequency.exponentialRampToValueAtTime(key * 1.12, start + 0.071)
      osc.frequency.exponentialRampToValueAtTime(key, start + duration * 0.56)
      osc.frequency.exponentialRampToValueAtTime(key * 0.72, start + duration)
      g.gain.setValueAtTime(0, start)
      g.gain.linearRampToValueAtTime(i ? 0.005 : 0.009, start + 0.063)
      g.gain.exponentialRampToValueAtTime(0.0001, start + duration)
      osc.connect(g).connect(master)
      osc.start(start)
      osc.stop(start + duration + 0.01)
    }
  }

  function mix(c: AudioContext) {
    const t = c.currentTime,
      wet = weather === 'rain'
    nextMix = t + 0.06
    // Deep swell leads the breaking crest. Offset periods avoid a metronomic wash.
    const phase = 0.87 * t + 0.54 * Math.sin(0.39 * t)
    const crest = 0.5 + 0.5 * Math.sin(phase - 0.72)
    const gust = 0.5 + 0.5 * Math.cos(0.53 * t + 0.74 * Math.sin(0.19 * t))
    const calm = weather === 'mist' ? 0.76 : 1 - 0.17 * night
    swell.gain.setTargetAtTime((0.78 + 0.26 * Math.sin(phase)) * calm, t, 0.28)
    surf.gain.setTargetAtTime((0.16 + 0.34 * crest * crest + 0.047 * Math.sin(2.57 * t)) * calm, t, 0.17)
    wind.gain.setTargetAtTime((wet ? 0.54 : 0.24) * (0.63 + 0.65 * gust), t, 0.42)
    // Short, irregular taps in the rain layer break up the steady noise.
    rain.gain.setTargetAtTime(wet ? 0.172 + 0.047 * gust : 0, t, 0.37)
    if (wet && rain.gain.value > 0.12 && Math.random() < 0.42) {
      const tap = t + 0.027 * Math.random()
      rain.gain.setTargetAtTime(0.29 + 0.09 * Math.random(), tap, 0.002)
      rain.gain.setTargetAtTime(0.176, tap + 0.006, 0.013)
    }
    if (t >= nextCall) {
      if (!wet && night < 0.45) gull(c, t)
      nextCall = t + 12 + Math.random() * 16
    }
  }

  function update(nextWeather: Weather, nextNight: number) {
    weather = nextWeather
    night = nextNight
    if (enabled && context?.state === 'running' && context.currentTime >= nextMix) mix(context)
  }
  return { toggle, update }
}
