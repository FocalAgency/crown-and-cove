import { N, type Season } from './world'

// North-up miniature using the same terrain grid as picking and rendering.
export function islandMap(heights: Float32Array, sea: number, compact = false) {
  const stride = compact ? 2 : 1
  // Leave open water around the southern castle and the northern headlands.
  const image = new ImageData(304 / stride, 208 / stride)
  const pixels = image.data
  for (let y = 0; y < image.height; y++) {
    const row = Math.round((y * stride - 104) * 1.18) + 164
    for (let x = 0; x < image.width; x++) {
      const col = Math.round((x * stride - 152) * 1.18) + 160
      const i = row * N + Math.min(N - 2, Math.max(1, col))
      const h = heights[i] - sea
      const light = Math.max(
        -46,
        Math.min(56, (heights[i - 1] - heights[i + 1] + heights[i - N] - heights[i + N]) * 42),
      )
      const j = (y * image.width + x) * 4
      if (h <= 0) {
        const shoal = Math.max(0, 1 + h / 4) ** 2
        pixels[j] = 10 + shoal * 55
        pixels[j + 1] = 56 + shoal * 157
        pixels[j + 2] = 81 + shoal * 119
      } else {
        const sand = Math.max(0, 1 - h / 0.72)
        const ridge = Math.min(1, Math.max(0, (h - 3) / 10))
        pixels[j] = 94 + 144 * sand + 72 * ridge + light
        pixels[j + 1] = 158 + 64 * sand - 8 * ridge + light
        pixels[j + 2] = 84 + 83 * sand + 49 * ridge + light
      }
      pixels[j + 3] = 255
    }
  }
  return image
}

export function paintMap(canvas: HTMLCanvasElement, image: ImageData) {
  canvas.width = image.width
  canvas.height = image.height
  canvas.getContext('2d')?.putImageData(image, 0, 0)
}

type Card = { seed: number; season: Season; time: number; map: ImageData }
export type SavedIsland = Card & { id: number }

// Keep the previews separate so browsing never reads every terrain buffer.
// A copy and its thumbnail always commit or roll back together.
async function access<T>(mode: IDBTransactionMode, run: (tx: IDBTransaction) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('crown-and-cove', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('islands', { autoIncrement: true })
      request.result.createObjectStore('cards', { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['islands', 'cards'], mode)
      tx.onabort = () => reject(tx.error)
      const request = run(tx)
      tx.oncomplete = () => resolve(request.result)
    })
  } finally {
    db.close()
  }
}

export function saveCopy(record: string, card: Card) {
  return access('readwrite', (tx) => {
    const request = tx.objectStore('islands').add(record)
    request.onsuccess = () => tx.objectStore('cards').add({ ...card, id: request.result })
    return request
  })
}

export function listCopies(): Promise<SavedIsland[]> {
  return access('readonly', (tx) => tx.objectStore('cards').getAll())
}
export function readCopy(id: number): Promise<string | undefined> {
  return access('readonly', (tx) => tx.objectStore('islands').get(id))
}
export function deleteCopy(id: number) {
  return access('readwrite', (tx) => {
    tx.objectStore('cards').delete(id)
    return tx.objectStore('islands').delete(id)
  })
}
