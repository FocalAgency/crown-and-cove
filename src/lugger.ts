import * as THREE from 'three'

const { sin, cos, PI } = Math
// Mipmaps filter the thread pattern away at island scale.
function canvasGrain() {
  const size = 128,
    data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = i % size,
      y = Math.floor(i / size)
    const thread = (x & 1) === (y & 1) ? 13 : -13
    const fleck = (Math.imul(i + 1789, 2654435761) >> 25) * 0.26
    const wear = 8 * sin((PI * y) / 4 + sin((PI * x) / 16)) + 6 * cos((PI * x) / 2)
    const c = Math.min(255, 225 + thread + fleck + wear)
    data[4 * i] = data[4 * i + 1] = data[4 * i + 2] = c
    data[4 * i + 3] = 255
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function wakeGeometry() {
  const vertices: number[] = [],
    colours: number[] = [],
    uv: number[] = []
  for (const side of [-1, 1]) {
    function point(j: number, edge: number) {
      const t = j / 40
      const w = 0.06 + 0.66 * Math.sqrt(t) + 0.53 * t * t + 0.04 * sin(47 * t)
      vertices.push(side * (w + edge * (0.05 + 0.085 * t)), 0, 1.17 - t * 4.24)
      colours.push(0.67, 0.93, 0.9, (1 - t) * (0.65 + 0.25 * cos(j * 11)) * (edge === 0 ? 1 : 0))
    }
    for (let j = 0; j < 40; j++)
      for (const e of [-1, 1]) {
        point(j, 0)
        point(j, e)
        point(j + 1, e)
        point(j, 0)
        point(j + 1, e)
        point(j + 1, 0)
      }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4))
  return g
}

export function fishingFleet(scene: THREE.Scene, lugger: THREE.BufferGeometry) {
  const boats = new THREE.InstancedMesh(
    lugger,
    new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: canvasGrain() }),
    4,
  )
  const wakes = new THREE.InstancedMesh(
    wakeGeometry(),
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
    }),
    4,
  )
  boats.name = 'Cornish fishing luggers'
  wakes.name = 'Lugger wakes'
  boats.receiveShadow = true
  boats.frustumCulled = wakes.frustumCulled = false
  boats.count = wakes.count = 0
  scene.add(boats, wakes)
  const pose = new THREE.Object3D()
  return {
    reset() {
      boats.count = wakes.count = 0
    },
    place(x: number, sea: number, z: number, yaw: number, speed: number, t: number) {
      pose.position.set(x, sea + 0.032 * sin(t), z)
      pose.rotation.set(0.025 * sin(t + 0.5), yaw, 0.057 * cos(t), 'YXZ')
      pose.scale.setScalar(1)
      pose.updateMatrix()
      boats.setMatrixAt(boats.count++, pose.matrix)
      boats.instanceMatrix.needsUpdate = true
      if (speed < 0.12) return
      pose.position.set(x, sea + 0.022, z)
      pose.rotation.set(0, yaw, 0)
      pose.scale.set(0.76 + speed * 0.24, 1, 0.43 + speed * 0.57)
      pose.updateMatrix()
      wakes.setMatrixAt(wakes.count++, pose.matrix)
      wakes.instanceMatrix.needsUpdate = true
    },
  }
}
