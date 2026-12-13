import * as THREE from 'three'

// Seamless relief atlas. Red stores split stone, green grass blades, blue shingle,
// alpha coarse mineral grain. Each layer can repeat at a different world scale.
export function makeGroundTile() {
  const size = 512,
    mask = size - 1
  const data = new Uint8ClampedArray(size * size * 4)
  let seed = 975313
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const at = (x: number, y: number) => 4 * ((x & mask) + (y & mask) * size)
  // Two nearest jittered mineral centres give an irregular fracture network.
  const points = Float32Array.from({ length: 256 * 3 }, random)
  function fracture(x: number, y: number) {
    const cx = Math.floor(x),
      cy = Math.floor(y)
    let nearest = 8,
      second = 8,
      tone = 0
    for (let v = cy - 1; v <= cy + 1; v++)
      for (let u = cx - 1; u <= cx + 1; u++) {
        const i = 3 * ((u & 15) + 16 * (v & 15))
        const d = (x - u - 0.08 - 0.84 * points[i]) ** 2 + (y - v - 0.08 - 0.84 * points[i + 1]) ** 2
        if (d < nearest) {
          second = nearest
          nearest = d
          tone = points[i + 2]
        } else if (d < second) second = d
      }
    const edge = Math.sqrt(second) - Math.sqrt(nearest)
    return 85 + tone * 73 + Math.min(1, edge * 3.2) * 47 - 74 * Math.max(0, 1 - edge * 13)
  }
  const tau = (Math.PI * 2) / size
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = at(x, y)
      const dx = 3 * Math.sin(tau * (5 * y + 2 * x)) + 1.5 * Math.cos(tau * (x * 12 - y * 14))
      const dy = 5 * Math.sin(tau * (3 * x - y)) + 1.7 * Math.sin(tau * (y * 12 + x * 14))
      const u = x + dx + random(),
        v = y + dy + random()
      data[i] = fracture(u / 32, v / 32) + 10 * (random() - 0.5)
      data[i + 1] = 107 + 23 * random()
      data[i + 2] = 96 + 54 * random()
      data[i + 3] = 255 * random()
    }
  // Groups of curved strokes share a root and wind direction. Spread the
  // coverage across neighbouring texels so tips stay soft as the camera pans.
  for (let j = 0; j < 8000; j++) {
    const x = random() * size,
      y = Math.floor(random() * size)
    const lean = 0.24 + 0.5 * Math.sin(tau * (3 * x - 2 * y)) + 0.28 * (random() - 0.5)
    const shade = 67 + 48 * random()
    for (let blade = 0; blade < 4; blade++) {
      const length = 4 + Math.floor(random() * 8)
      const bend = (blade - 1.5) * 0.35 + random() * 0.13
      for (let d = 0; d < length; d++) {
        const t = d / (length - 1)
        const u = x + d * (lean + bend * t)
        const left = Math.floor(u)
        const tint = shade + 106 * t
        for (let k = 0; k <= 1; k++) {
          const i = at(left + k, y + d) + 1
          data[i] += (tint - data[i]) * (1 - Math.abs(left + k - u))
        }
      }
    }
  }
  for (let j = 0; j < 2900; j++) {
    const x = random() * size,
      y = random() * size,
      r = 1 + 5 * random() ** 3
    const tint = 90 + random() * 90
    for (let a = -6; a <= 6; a++)
      for (let b = -5; b <= 5; b++) {
        const d = (a * a + b * b * 1.75) / (r * r)
        if (d < 1) data[at(x + a, y + b) + 2] = tint + (54 * b) / r - 60 * d * d
      }
  }
  const map = new THREE.DataTexture(new Uint8Array(data.buffer), size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
