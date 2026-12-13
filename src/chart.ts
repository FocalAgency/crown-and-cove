import { seaLevel } from './simulation'
import { N, type World } from './world'

// Shade at terrain resolution, independent of the display's pixel density. The
// falloff into transparent water lets the welcome screen supply the deep sea.
function relief(h: Float32Array, sea: number) {
  const layer = document.createElement('canvas')
  layer.width = layer.height = N
  const ctx = layer.getContext('2d')
  if (!ctx) return layer
  const image = ctx.createImageData(N, N)
  const pixels = image.data
  for (let i = 0; i < h.length; i++) {
    const height = h[i] - sea
    if (height < -4) continue
    const j = i * 4
    if (height <= 0) {
      pixels[j] = 46
      pixels[j + 1] = 178
      pixels[j + 2] = 179
      pixels[j + 3] = (4 + height) ** 2 * 4
    } else {
      // A raking light from the north-west reveals the slopes between contours.
      const edge = i < N || i >= h.length - N || i % N === 0 || i % N === N - 1
      const slope = edge ? 0 : h[i + 1] - h[i - 1] + h[i + N] - h[i - N]
      const light = Math.min(34, Math.max(-24, slope * 13))
      const rise = Math.min(height, 16)
      pixels[j] = 25 + rise * 6 + light
      pixels[j + 1] = 91 + rise * 3 + light
      pixels[j + 2] = 94 + rise + light * 0.7
      pixels[j + 3] = 245
    }
  }
  ctx.putImageData(image, 0, 0)
  return layer
}

function graticule(ctx: CanvasRenderingContext2D, fine: number) {
  ctx.strokeStyle = '#8fe0da26'
  ctx.lineWidth = fine
  ctx.beginPath()
  for (let i = 0; i <= N; i += 20) {
    ctx.moveTo(i, -20)
    ctx.lineTo(i, N + 20)
    ctx.moveTo(-20, i)
    ctx.lineTo(N + 20, i)
  }
  ctx.stroke()
  ctx.strokeStyle = '#a4eade66'
  ctx.beginPath()
  for (let x = 0; x < N; x += 40)
    for (let z = 0; z < N; z += 40) {
      ctx.moveTo(x - 1.4, z)
      ctx.lineTo(x + 1.4, z)
      ctx.moveTo(x, z - 1.4)
      ctx.lineTo(x, z + 1.4)
    }
  ctx.stroke()
}

function compass(ctx: CanvasRenderingContext2D, compact: boolean, h: Float32Array, sea: number) {
  const x = 250,
    z = 60
  // A reshaped coast might reach the rose. Leave the terrain unobstructed.
  for (let row = z - 18; row <= z + 18; row++)
    for (let col = x - 18; col <= x + 18; col++) if (h[row * N + col] > sea) return
  ctx.save()
  ctx.translate(x, z)
  if (compact) ctx.scale(1.2, 1.2)
  ctx.lineWidth = compact ? 0.5 : 0.24
  ctx.strokeStyle = '#f8d49d42'
  ctx.beginPath()
  for (let i = 0; i < 16; i++) {
    ctx.moveTo(12, 0)
    ctx.lineTo(340, 0)
    ctx.rotate(Math.PI / 8)
  }
  ctx.stroke()
  ctx.strokeStyle = ctx.fillStyle = '#ffdfa4'
  ctx.beginPath()
  ctx.arc(0, 0, 10, 0, Math.PI * 2)
  if (!compact) {
    for (let i = 0; i < 64; i++) {
      ctx.moveTo(i % 4 ? 9.2 : 8.6, 0)
      ctx.lineTo(10, 0)
      ctx.rotate(Math.PI / 32)
    }
  }
  ctx.stroke()
  for (let i = 0; i < 8; i++) {
    const length = i % 2 ? 7 : 15
    const base = i % 2 ? 1 : 1.9
    ctx.beginPath()
    ctx.moveTo(-base, -base)
    ctx.lineTo(0, -length)
    ctx.lineTo(0, 0)
    ctx.fill()
    ctx.lineTo(base, -base)
    ctx.lineTo(0, -length)
    ctx.stroke()
    ctx.rotate(Math.PI / 4)
  }
  ctx.fillStyle = '#092e42'
  ctx.beginPath()
  ctx.arc(0, 0, 1.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

// Trace the player's actual heightfield while the compressed meshes decode.
// A single static chart needs neither a thumbnail download nor a second WebGL context.
export function drawChart(canvas: HTMLCanvasElement, world: World) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { h } = world
  const sea = seaLevel(world)
  const width = canvas.getBoundingClientRect().width
  const compact = width < 620
  const size = Math.min(1490, Math.ceil(width * devicePixelRatio))
  canvas.width = canvas.height = size
  const scale = size / 360
  ctx.translate(size / 2, size / 2)
  ctx.scale(scale, scale)
  ctx.translate(-(N - 1) / 2, -(N - 1) / 2)
  const fine = compact ? 0.38 : 0.22
  graticule(ctx, fine)
  compass(ctx, compact, h, sea)
  ctx.drawImage(relief(h, sea), -0.5, -0.5)
  const levels = compact
    ? [-4, -2, -1, 0, 1, 2, 3, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]
    : [-4, -2, -1, 0, 0.75, 1.5, 2.25, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22]
  const paths = levels.map(() => new Path2D())
  for (let z = 0; z < N - 1; z++)
    for (let x = 0; x < N - 1; x++) {
      const i = z * N + x,
        a = h[i] - sea,
        b = h[i + 1] - sea,
        c = h[i + N + 1] - sea,
        d = h[i + N] - sea
      const min = Math.min(a, b, c, d),
        max = Math.max(a, b, c, d)
      if (min === max) continue
      for (let k = 0; k < levels.length && levels[k] < max; k++) {
        const level = levels[k]
        if (level < min) continue
        const path = paths[k]
        let drawing = false
        const point = (px: number, pz: number) => {
          if (drawing) path.lineTo(x + px, z + pz)
          else path.moveTo(x + px, z + pz)
          drawing = !drawing
        }
        if (a > level !== b > level) point((level - a) / (b - a), 0)
        if (b > level !== c > level) point(1, (level - b) / (c - b))
        if (c > level !== d > level) point((level - d) / (c - d), 1)
        if (d > level !== a > level) point(0, (level - a) / (d - a))
      }
    }
  ctx.lineCap = 'round'
  paths.forEach((path, i) => {
    const level = levels[i]
    if (level === 0) {
      ctx.lineWidth = compact ? 2.6 : 1.6
      ctx.strokeStyle = '#80f5df29'
      ctx.stroke(path)
      ctx.lineWidth = compact ? 1.2 : 0.7
      ctx.strokeStyle = '#b6ffec'
    } else {
      ctx.lineWidth = level % 4 ? fine : fine * 1.45
      ctx.strokeStyle = level < 0 ? '#69c9cd69' : level >= 10 ? '#ffe2a69c' : '#91e5cd8e'
    }
    ctx.stroke(path)
  })
}
