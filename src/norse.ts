import * as THREE from 'three'

type Pose = { x: number; y: number; z: number; yaw: number; pace: number }
const { sin, cos, PI } = Math
const wool = [0x892535, 0x176165, 0xb77a22, 0x394562, 0x703745, 0x356259]
const hair = [0x78422a, 0xcc8031, 0x472e23, 0xa79273, 0xb95c30]
const skin = [0xd59c72, 0xce8556, 0xb87351, 0xe1ad80]
const brass = 0xe4ae50,
  hide = 0x4c2f22,
  iron = 0x475363,
  linen = 0xe7cea0

function raven() {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 256
  const c = canvas.getContext('2d')!
  c.fillStyle = '#872030'
  c.fillRect(0, 0, 384, 256)
  c.strokeStyle = '#e9aa51'
  c.lineWidth = 10
  c.strokeRect(12, 12, 360, 232)
  c.beginPath()
  c.arc(181, 127, 83, 0, 2 * PI)
  c.fillStyle = '#f4dc9c'
  c.fill()
  c.fillStyle = '#1e2330'
  c.fill(
    new Path2D(
      'M152 104 Q119 58 51 46 L94 78 58 69 99 99 78 97 121 132 145 135 157 159 127 198 169 182 192 209 212 174 186 161 208 122 255 119 238 103 270 98 244 93 302 51 Q212 55 187 103 L171 77 150 76 123 91 150 91Z',
    ),
  )
  c.fillStyle = '#f4dc9c'
  c.fillRect(156, 81, 6, 6)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// The crew shares six primitive batches. Each limb is posed in the local
// frame of its owner, then uploaded directly to an instance matrix.
export function createCrew() {
  const group = new THREE.Group()
  group.name = 'Norse landing party'
  const batches: THREE.InstancedMesh[] = []
  const material = new THREE.MeshLambertMaterial()
  const origin = new THREE.Object3D(),
    local = new THREE.Object3D(),
    matrix = new THREE.Matrix4()
  const color = new THREE.Color()
  function batch(name: string, geometry: THREE.BufferGeometry, perPerson: number) {
    const mesh = new THREE.InstancedMesh(geometry, material, 12 * perPerson)
    mesh.name = name
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    group.add(mesh)
    batches.push(mesh)
    return (
      paint: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      pitch = 0,
      roll = 0,
      yaw = 0,
    ) => {
      local.position.set(x, y, z)
      local.scale.set(w, h, d)
      local.rotation.set(pitch, yaw, roll, 'ZXY')
      local.updateMatrix()
      mesh.setMatrixAt(mesh.count, matrix.multiplyMatrices(origin.matrix, local.matrix))
      mesh.setColorAt(mesh.count++, color.setHex(paint))
    }
  }
  const round = batch('Wool and leather', new THREE.SphereGeometry(0.5, 8, 6), 24)
  const tube = batch('Braid and boots', new THREE.CylinderGeometry(0.5, 0.5, 1, 10), 26)
  const flare = batch('Mantles and hems', new THREE.CylinderGeometry(0.36, 0.5, 1, 12), 8)
  const cone = batch('Helms and braids', new THREE.ConeGeometry(0.5, 1, 12), 6)
  const box = batch('Buckles and trim', new THREE.BoxGeometry(), 12)
  const disc = batch('Painted quarters', new THREE.CircleGeometry(0.5, 8, 0, PI / 2), 4)
  const cloth = new THREE.PlaneGeometry(1, 1, 20, 5)
  const flag = new THREE.Mesh(cloth, new THREE.MeshLambertMaterial({ map: raven(), side: THREE.DoubleSide }))
  flag.castShadow = true
  flag.visible = false
  flag.name = 'Raven of the northern sea'
  group.add(flag)
  function banner(x: number, y: number, z: number, t: number) {
    tube(0x86512c, x, y + 0.23, z, 0.021, 1.35, 0.021)
    round(brass, x, y + 0.923, z, 0.06, 0.067, 0.06)
    flag.position.set(x, y + 0.67, z).applyMatrix4(origin.matrix)
    flag.rotation.y = origin.rotation.y + 0.59
    const { position, uv } = cloth.attributes
    for (let j = 0; j < position.count; j++) {
      const u = uv.getX(j),
        v = uv.getY(j) - 0.5
      const wave = sin(u * 8 - t * 5 + v * 0.65)
      position.setXYZ(
        j,
        0.63 * u,
        0.41 * v + u * (0.022 * wave - 0.035),
        u * (0.082 * wave + 0.04 * sin(t * 3)),
      )
    }
    position.needsUpdate = true
    cloth.computeVertexNormals()
  }

  function sailor(p: Pose, i: number, t: number) {
    const dye = wool[i % wool.length],
      cape = wool[(i + 2) % wool.length],
      face = skin[i % 4],
      beard = hair[i % 5]
    const phase = t * 8.4 + i * 2.38
    const stride = sin(phase) * p.pace
    const lift = 0.022 * stride * stride
    const breathe = 0.005 * sin(2.6 * t + i)
    origin.position.set(p.x, p.y + lift + breathe, p.z)
    origin.rotation.y = p.yaw
    origin.updateMatrix()
    for (const s of [-1, 1]) {
      // A planted foot stays on the ground as the hip rises. The returning
      // foot rolls forward under a bent knee.
      const step = s * stride
      const swing = Math.max(0, s * cos(phase)) * p.pace
      const ankle = 0.056 + 0.086 * swing - lift - breathe
      const knee = 0.215 + 0.042 * swing,
        kneeZ = 0.082 * step + 0.1 * swing
      const footZ = 0.146 * step
      const thigh = Math.atan2(kneeZ, 0.399 - knee),
        calf = Math.atan2(footZ - kneeZ, knee - ankle)
      tube(
        0x514744,
        s * 0.065,
        (knee + 0.399) / 2,
        kneeZ / 2,
        0.099,
        Math.hypot(kneeZ, 0.399 - knee) + 0.045,
        0.1,
        -thigh,
      )
      tube(
        hide,
        s * 0.065,
        (knee + ankle) / 2,
        (kneeZ + footZ) / 2,
        0.084,
        Math.hypot(footZ - kneeZ, knee - ankle) + 0.012,
        0.084,
        -calf,
      )
      round(hide, s * 0.065, ankle - 0.016, footZ + 0.026, 0.095, 0.083, 0.155)
      for (const r of [0.18, 0.42])
        tube(
          0x9f734d,
          s * 0.065,
          knee + (ankle - knee) * r,
          kneeZ + (footZ - kneeZ) * r,
          0.089,
          0.021,
          0.089,
          -calf,
        )

      const bearer = i === 0 && s === 1
      const elbowZ = bearer ? 0.035 : -step * 0.074
      const handZ = bearer ? 0.17 : 0.048 - step * 0.14
      const handY = bearer ? 0.562 : 0.382 + 0.044 * step * step
      round(dye, s * 0.151, 0.591, elbowZ * 0.5, 0.107, 0.21, 0.112, Math.atan2(-elbowZ, 0.15), s * 0.2)
      tube(iron, s * 0.167, 0.52, elbowZ, 0.096, 0.053, 0.095)
      const arm = Math.atan2(elbowZ - handZ, 0.52 - handY)
      tube(
        0x77503a,
        s * 0.171,
        (0.52 + handY) / 2,
        (elbowZ + handZ) / 2,
        0.078,
        Math.hypot(0.52 - handY, elbowZ - handZ),
        0.08,
        arm,
      )
      tube(brass, s * 0.171, 0.2 * 0.52 + 0.8 * handY, 0.2 * elbowZ + 0.8 * handZ, 0.083, 0.018, 0.085, arm)
      round(face, s * 0.171, handY, handZ, 0.082, 0.089, 0.082)
      if (bearer) banner(0.171, handY, handZ, t)
    }

    // Wool tunic with mail edging, folded mantle, clasp and leather girdle.
    round(dye, 0, 0.576, 0, 0.29, 0.323, 0.196)
    flare(dye, 0, 0.429, 0, 0.299, 0.157, 0.218)
    tube(iron, 0, 0.351, 0, 0.319, 0.036, 0.236)
    tube(linen, 0, 0.377, 0, 0.307, 0.014, 0.228)
    tube(hide, 0, 0.49, 0, 0.269, 0.048, 0.2)
    box(brass, 0, 0.49, 0.103, 0.056, 0.042, 0.012)
    box(hide, 0, 0.49, 0.111, 0.034, 0.023, 0.006)
    const flutter = 0.033 * stride
    flare(cape, 0, 0.484, -0.12, 0.358, 0.421, 0.129, 0.24 + flutter)
    flare(cape, 0, 0.666, -0.011, 0.441, 0.094, 0.264)
    round(0x796454, 0, 0.705, -0.009, 0.326, 0.081, 0.237)
    round(brass, -0.077, 0.666, 0.094, 0.054, 0.053, 0.018)

    // Nose, cheek hair, moustache, individual braids and a rounded brow.
    round(beard, 0, 0.799, -0.028, 0.21, 0.23, 0.19)
    round(face, 0, 0.789, 0.019, 0.177, 0.209, 0.169)
    round(beard, 0, 0.726, 0.059, 0.178, 0.108, 0.115)
    cone(beard, 0, 0.697, 0.068, 0.139, 0.14 + (i % 3) * 0.034, 0.09, PI - 0.2)
    round(face, 0, 0.786, 0.102, 0.037, 0.05, 0.036)
    for (const s of [-1, 1]) {
      round(0x282025, s * 0.036, 0.798, 0.096, 0.015, 0.011, 0.01)
      round(beard, s * 0.029, 0.756, 0.113, 0.078, 0.024, 0.029, 0, -s * 0.28)
      round(beard, s * 0.082, 0.759, 0.007, 0.034, 0.173, 0.073)
      tube(brass, s * 0.082, 0.697, 0.007, 0.033, 0.016, 0.052)
    }
    if (i % 3 !== 2) {
      round(iron, 0, 0.855, 0, 0.223, 0.15, 0.218)
      cone(0x76818a, 0, 0.898, 0, 0.205, 0.161, 0.205)
      tube(0x303844, 0, 0.838, 0, 0.235, 0.041, 0.233)
      tube(brass, 0, 0.85, 0, 0.238, 0.012, 0.235)
      box(iron, 0, 0.815, 0.117, 0.023, 0.092, 0.018)
      round(brass, 0, 0.966, 0, 0.033, 0.033, 0.033)
    } else {
      round(beard, 0, 0.866, -0.016, 0.219, 0.132, 0.221)
      tube(cape, 0, 0.842, -0.012, 0.231, 0.033, 0.236)
    }

    // Quartered heraldic roundels, painted on the back of each cloak.
    box(hide, 0, 0.53, -0.167, 0.119, 0.144, 0.091)
    tube(hide, 0, 0.53, -0.218, 0.389, 0.029, 0.389, PI / 2)
    for (let q = 0; q < 4; q++)
      disc(q % 2 ? linen : dye, 0, 0.53, -0.234, 0.352, 0.352, 1, 0, (q * PI) / 2 + 0.37, PI)
    round(brass, 0, 0.53, -0.239, 0.077, 0.077, 0.021)
  }
  function update(poses: Pose[], seconds: number) {
    for (const mesh of batches) mesh.count = 0
    flag.visible = poses.length > 0
    for (let i = 0; i < Math.min(12, poses.length); i++) sailor(poses[i], i, seconds)
    for (const mesh of batches) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
  return { group, update }
}
