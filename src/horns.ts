// Breath envelope, slightly detuned reeds and distant echoes. Audio begins only
// on explicit playback and is disconnected on pause, seek, exit or mute.
export function createHorns() {
  let context: AudioContext | undefined
  let master: GainNode | undefined
  function silence() {
    master?.disconnect()
    master = undefined
    if (context?.state === 'running') void context.suspend().catch(() => {})
  }
  function start() {
    if (!window.AudioContext) return
    try {
      context ??= new AudioContext()
    } catch {
      return
    }
    master?.disconnect()
    void context.resume().catch(() => {})
    master = context.createGain()
    master.gain.value = 0.14
    master.connect(context.destination)
  }
  function call(note: number) {
    if (!context || !master) return
    const c = context
    for (const [delay, level] of [
      [0, 1],
      [0.39, 0.18],
      [0.81, 0.08],
    ]) {
      const at = c.currentTime + delay
      for (const [multiple, volume] of [
        [1, 1],
        [2.006, 0.45],
        [3, 0.25],
        [4.007, 0.125],
        [5.01, 0.07],
      ]) {
        const gain = c.createGain(),
          osc = c.createOscillator()
        const f = note * multiple
        osc.frequency.setValueAtTime(f * 0.76, at)
        osc.frequency.exponentialRampToValueAtTime(f, at + 0.23)
        osc.frequency.linearRampToValueAtTime(f * 0.965, at + 1.55)
        gain.gain.setValueAtTime(0, at)
        gain.gain.linearRampToValueAtTime(volume * level, at + 0.25)
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 2.3)
        osc.connect(gain).connect(master)
        osc.start(at)
        osc.stop(at + 2.31)
      }
    }
  }
  return { start, call, silence }
}
