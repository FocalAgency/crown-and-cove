import * as T from 'three'
import { model } from './coastalModel'

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const oak = 0x834b2b,
  tar = 0x41271f,
  honey = 0xc68641,
  gold = 0xe9b65b,
  red = 0xa32424,
  linen = 0xffedc4
const { sin, cos, PI } = Math
const stations = [-1.96, -1.4, -0.84, -0.28, 0.28, 0.84, 1.4, 1.96]
const width = (z: number) => 0.725 * (1 - (z / 3.2) ** 2)
const sheer = (z: number) => 0.485 + 0.47 * (z / 3.2) ** 4

// All timber and cloth detail is in local coordinates so the grain travels with the ship.
function kit() {
  const { add, finish } = model()
  function rod(a: T.Vector3, b: T.Vector3, r: number, c: number, end = r, n = 6) {
    const direction = b.clone().sub(a)
    const shape = new T.CylinderGeometry(end, r, direction.length(), n)
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0, 1, 0), direction.normalize()))
    shape.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    add(shape, c)
  }
  function oval(x: number, y: number, z: number, w: number, h: number, d: number, c: number, tilt = 0) {
    add(new T.SphereGeometry(1, 8, 5).scale(w, h, d).rotateX(tilt).translate(x, y, z), c)
  }
  function panel(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3, col: number) {
    const geometry = new T.BufferGeometry().setFromPoints([a, b, c, a, c, d])
    geometry.computeVertexNormals()
    add(geometry, col)
  }
  function bake() {
    const g = finish(),
      p = g.attributes.position
    const uv = []
    for (let i = 0; i < p.count; i++)
      uv.push(0.83 * p.getX(i) + 0.35 * p.getZ(i), 1.25 * p.getY(i) + 0.23 * p.getX(i))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    return g
  }
  return { add, rod, oval, panel, bake }
}

function hull() {
  const { add, rod, oval, panel, bake } = kit()
  const boards = [0x4b2920, 0x603728, 0x794126, 0x985634, 0x884728, 0x673322, red]
  for (let i = 0; i < 32; i++) {
    const a = (i - 16) * 0.2,
      b = a + 0.2
    for (const side of [-1, 1]) {
      function point(z: number, k: number, lip = 0) {
        const t = k / 7
        return v(side * (width(z) * Math.sqrt(t) + lip), -0.39 + t * (sheer(z) + 0.39), z)
      }
      for (let k = 0; k < 7; k++) {
        const p = point(a, k + 1, 0.016),
          q = point(b, k + 1, 0.016)
        panel(point(a, k), point(b, k), q, p, boards[k])
        panel(p, q, point(b, k + 1), point(a, k + 1), tar)
      }
      rod(point(a, 7), point(b, 7), 0.034, honey)
      rod(point(a, 6, 0.017), point(b, 6, 0.017), 0.014, gold, 0.014, 4)
    }
    const deck = (z: number, j: number) => v(width(z) * j * 0.198, 0.121 + 0.43 * (z / 3.2) ** 4, z)
    for (let j = -4; j < 4; j++)
      panel(deck(a, j), deck(b, j), deck(b, j + 1), deck(a, j + 1), j % 2 ? 0x925332 : 0xa76336)
  }
  for (const z of stations) {
    const w = width(z)
    add(new T.BoxGeometry(1.78 * w, 0.062, 0.207).translate(0, 0.317, z), honey)
    for (const side of [-1, 1]) {
      const x = side * w * 0.46,
        skin = 0xd79966,
        coat = [0x3a5e62, 0x8b3526, 0x585741, 0x79523c][(stations.indexOf(z) + (side + 1)) % 4]
      oval(x, 0.477, z, 0.132, 0.184, 0.111, coat, 0.12)
      oval(x, 0.718, z, 0.101, 0.104, 0.098, skin)
      oval(x, 0.686, z - 0.068, 0.084, 0.093, 0.064, tar)
      oval(x, 0.795, z, 0.115, 0.084, 0.116, coat)
      rod(v(x, 0.756, z), v(x, 0.789, z), 0.119, 0x54392b, 0.119, 9)
      for (const hand of [-1, 1]) {
        rod(v(x + 0.094 * hand, 0.569, z), v(x + 0.082 * hand, 0.532, z - 0.19), 0.046, coat)
        oval(x + 0.082 * hand, 0.532, z - 0.19, 0.043, 0.039, 0.054, skin)
      }
      const off = side * (w + 0.056),
        y = sheer(z) - 0.12
      const disk = (a: number, b: number, r: number, c: number) =>
        rod(v(off + side * a, y, z), v(off + side * b, y, z), r, c, r, 16)
      disk(-0.044, 0.015, 0.219, tar)
      disk(0.015, 0.026, 0.204, gold)
      disk(0.026, 0.034, 0.184, stations.indexOf(z) % 2 ? 0x244448 : red)
      disk(0.034, 0.039, 0.091, tar)
      oval(off + side * 0.04, y, z, 0.057, 0.072, 0.072, gold)
    }
  }
  // Curved stem and stern, with contrasting inlays down the carved neck.
  function carving(points: number[][]) {
    for (let i = 1; i < points.length; i++) {
      const [y, z, r] = points[i - 1],
        [h, k, q] = points[i]
      rod(v(0, y, z), v(0, h, k), r, oak, q, 9)
      oval(0, h, k, q, q, q, oak)
      for (const s of [-1, 1]) rod(v(s * r, y, z), v(s * q, h, k), 0.026, gold)
    }
  }
  carving([
    [0.08, 3.08, 0.089],
    [0.72, 3.17, 0.113],
    [1.01, 3.24, 0.144],
    [1.24, 3.2, 0.144],
    [1.47, 3.105, 0.129],
    [1.68, 3.135, 0.113],
    [1.84, 3.26, 0.117],
  ])
  carving([
    [0.11, -3.09, 0.07],
    [0.89, -3.19, 0.105],
    [1.2, -3.12, 0.107],
    [1.42, -2.98, 0.097],
    [1.59, -3.035, 0.081],
    [1.63, -3.2, 0.065],
    [1.52, -3.26, 0.058],
    [1.45, -3.18, 0.037],
  ])
  for (let i = 0; i < 4; i++)
    rod(v(0, 1.23 + 0.124 * i, 3.1), v(0, 1.35 + 0.124 * i, 2.86 + 0.043 * cos(i)), 0.081, honey, 0.007)
  oval(0, 1.873, 3.275, 0.172, 0.178, 0.236, oak)
  oval(0, 1.883, 3.506, 0.123, 0.092, 0.227, honey, 0.16)
  oval(0, 1.719, 3.475, 0.098, 0.049, 0.208, oak, 0.24)
  for (const s of [-1, 1]) {
    rod(v(0.087 * s, 1.96, 3.195), v(0.147 * s, 2.193, 2.977), 0.078, gold, 0.008)
    oval(0.148 * s, 1.927, 3.337, 0.036, 0.047, 0.062, gold)
    oval(0.175 * s, 1.927, 3.347, 0.021, 0.029, 0.024, tar)
    oval(0.101 * s, 1.906, 3.614, 0.022, 0.023, 0.036, tar)
  }
  rod(v(0, 0.121, 0), v(0, 4.57, 0), 0.091, oak, 0.041, 10)
  rod(v(-2.04, 4.02, 0.091), v(2.04, 4.02, 0.091), 0.052, oak)
  for (const s of [-1, 1]) {
    rod(v(0, 4.42, 0), v(s * 1.62, 4.02, 0.091), 0.014, tar)
    rod(v(0, 4.25, 0), v(0.02, 0.83, s * 2.98), 0.014, tar)
    rod(v(s * 1.98, 4.02, 0.091), v(s * 0.489, 0.49, -2.04), 0.012, tar)
    for (let i = 0; i < 3; i++) rod(v(0, 3.93, 0), v(s * 0.649, 0.49, -0.46 - i * 0.43), 0.011, tar)
  }
  for (let i = 0; i < 5; i++) rod(v(0, 4.22 + i * 0.051, 0), v(0, 4.25 + i * 0.051, 0), 0.07, honey)
  panel(v(0, 4.52, 0), v(0.22, 4.53, -0.45), v(0.19, 4.39, -0.81), v(0, 4.34, 0), red)
  return bake()
}

function cloth() {
  const { panel, bake } = kit()
  function p(i: number, j: number) {
    const u = i / 36,
      t = j / 16
    return v(
      3.72 * (u - 0.5) * (1 - 0.079 * sin(PI * t)),
      -2.67 * t + 0.079 * t * sin(PI * u),
      0.12 + 0.57 * sin(PI * t) * (0.46 + 0.54 * sin(PI * u)) + 0.051 * t * sin(18 * PI * u) + 0.14 * t,
    )
  }
  for (let i = 0; i < 36; i++)
    for (let j = 0; j < 16; j++) {
      const color = j === 15 ? 0x80221a : Math.floor(i / 4) % 2 ? linen : red
      panel(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), color)
    }
  return bake()
}

function assets() {
  const data = new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < 128 * 128; i++) {
    const c = 219 + 15 * sin(i * 2.44) + 11 * cos(i * 0.017) + 13 * cos(i * PI)
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = c
    data[i * 4 + 3] = 255
  }
  const map = new T.DataTexture(data, 128, 128)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const oar = kit()
  oar.rod(v(-0.37, 0, 0), v(1.26, 0, 0), 0.024, honey)
  oar.oval(1.138, 0, 0, 0.264, 0.024, 0.088, oak)
  return {
    hull: hull(),
    cloth: cloth(),
    oar: oar.bake(),
    material: new T.MeshLambertMaterial({ map, vertexColors: true, side: T.DoubleSide }),
  }
}
let shared: ReturnType<typeof assets> | undefined

export function createLongship() {
  const parts = (shared ??= assets())
  const group = new T.Group()
  group.name = 'Dragon longship'
  const hull = new T.Mesh(parts.hull, parts.material)
  const sail = new T.Mesh(parts.cloth, parts.material)
  const oars = new T.InstancedMesh(parts.oar, parts.material, stations.length * 2)
  hull.name = 'Clinker hull and crew'
  sail.name = 'Striped wool sail'
  oars.name = 'Sweeps'
  oars.frustumCulled = false
  oars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  hull.receiveShadow = sail.receiveShadow = true
  hull.castShadow = sail.castShadow = true
  sail.position.y = 4.02
  group.add(hull, sail, oars)
  const pivot = new T.Object3D()
  function update(seconds: number, landed: number) {
    const furl = T.MathUtils.smoothstep(landed, 0, 1)
    const cycle = seconds * 3.42
    sail.scale.set(1, 1 - 0.84 * furl, (1 - 0.58 * furl) * (1 + 0.067 * sin(seconds * 2.19)))
    let i = 0
    for (const z of stations)
      for (const s of [-1, 1]) {
        const pos = z - 0.24
        pivot.position.set(s * width(pos), sheer(pos), pos)
        pivot.rotation.set(
          0,
          (s < 0 ? PI : 0) + s * (0.37 * sin(cycle) * (1 - furl) + 1.47 * furl),
          (-0.346 + 0.174 * cos(cycle)) * (1 - furl),
          'YXZ',
        )
        pivot.scale.set(1 - 0.48 * furl, 1, 1)
        pivot.updateMatrix()
        oars.setMatrixAt(i++, pivot.matrix)
      }
    oars.instanceMatrix.needsUpdate = true
  }
  update(0, 0)
  return { group, update }
}
