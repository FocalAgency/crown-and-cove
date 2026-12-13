import * as THREE from 'three'
import { capacity } from './placement'
import { roles, type Models, type Role } from './models'

export type Citizen = Exclude<Role, 'fawn' | 'buck' | 'doe'>
type Animal = Exclude<Role, Citizen>
const { sin, cos, PI } = Math
const joints = 15
const maxActors = capacity * 6 + 12

// Each row holds one actor's rigid bone transforms in bind space. All the
// copies of a given model share one draw call, including their moving parts.
function skin(palette: { value: THREE.DataTexture }, winter: { value: number }) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { poseAtlas: palette, winterCoat: winter })
    shader.vertexShader =
      `
      uniform highp sampler2D poseAtlas;
      uniform float winterCoat;
      attribute float joint;
      attribute vec2 actor;
      varying vec3 fabric;
    ` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
      #include <beginnormal_vertex>
      ivec2 cell=ivec2(int(joint)*4,int(actor.x));
      mat4 pose=mat4(texelFetch(poseAtlas,cell,0),texelFetch(poseAtlas,cell+ivec2(1,0),0),
                     texelFetch(poseAtlas,cell+ivec2(2,0),0),texelFetch(poseAtlas,cell+ivec2(3,0),0));
      objectNormal=mat3(pose)*objectNormal;
      fabric=position;
      if(actor.y>.5 && winterCoat>.5){
        float russet=smoothstep(.05,.28,vColor.r-vColor.g);
        vColor.rgb=mix(vColor.rgb,vec3(.32,.245,.18)*(.34+vColor.r),russet*.89);
      }
    `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      vec3 transformed=(pose*vec4(position,1.)).xyz;
    `,
        )
    shader.fragmentShader =
      'varying vec3 fabric;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      // Filter the fine textile grain out at island scale.
      vec2 thread = vec2(fabric.x+.57*fabric.z,fabric.y)*157.;
      float nearView=1.-smoothstep(.65,3.,length(fwidth(thread)));
      diffuseColor.rgb*=.96+.06*smoothstep(.08,.74,fabric.y)+.036*nearView*sin(thread.x)*cos(thread.y);
    `,
      )
  }
  return material
}

function contacts(scene: THREE.Scene) {
  const material = new THREE.MeshBasicMaterial({
    color: 0x291f18,
    opacity: 0.72,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 atGround;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\natGround=position.xz*2.;',
      )
    shader.fragmentShader =
      'varying vec2 atGround;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.a*=1.-smoothstep(.18,1.,length(atGround));',
      )
  }
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry().rotateX(-PI / 2), material, maxActors)
  mesh.frustumCulled = false
  mesh.name = 'Contact shadows'
  scene.add(mesh)
  return mesh
}

export function createCast(scene: THREE.Scene, models: Models) {
  const data = new Float32Array(joints * 16 * maxActors)
  // Keep the common small island upload small. Grow the GPU texture only
  // when a larger cast is actually visible. CPU matrices keep their rows.
  const atlas = (rows: number) =>
    new THREE.DataTexture(
      data.subarray(0, rows * joints * 16),
      joints * 4,
      rows,
      THREE.RGBAFormat,
      THREE.FloatType,
    )
  const palette = { value: atlas(32) }
  const winter = { value: 0 }
  const material = skin(palette, winter)
  const shade = contacts(scene)
  const batches = new Map<Role, THREE.InstancedMesh>()
  for (const role of roles) {
    const g = models[role]
    g.setAttribute(
      'actor',
      new THREE.InstancedBufferAttribute(new Float32Array(maxActors * 2), 2).setUsage(THREE.DynamicDrawUsage),
    )
    const mesh = new THREE.InstancedMesh(g, material, maxActors)
    mesh.name = role
    mesh.count = 0
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    scene.add(mesh)
    batches.set(role, mesh)
  }
  const frustum = new THREE.Frustum(),
    sphere = new THREE.Sphere(new THREE.Vector3(), 1.3)
  const transform = new THREE.Object3D(),
    projection = new THREE.Matrix4()
  const bones = Array.from({ length: joints }, () => new THREE.Matrix4())
  const rotation = new THREE.Euler(0, 0, 0, 'YXZ')
  const pivot = new THREE.Vector3(),
    offset = new THREE.Vector3()
  function begin(camera: THREE.Camera, season: string) {
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(projection)
    winter.value = Number(season === 'winter')
    for (const mesh of batches.values()) mesh.count = 0
    shade.count = 0
  }
  function place(
    role: Role,
    x: number,
    y: number,
    z: number,
    yaw: number,
    scale: number,
    wild: boolean,
    pitch = 0,
    roll = 0,
  ) {
    sphere.center.set(x, y + 0.44, z)
    if (!frustum.intersectsSphere(sphere) || shade.count >= maxActors) return false
    const mesh = batches.get(role)!
    mesh.geometry.attributes.actor.setXY(mesh.count, shade.count, Number(wild))
    transform.position.set(x, y, z)
    transform.rotation.set(pitch, yaw, roll, 'YXZ')
    transform.scale.setScalar(scale)
    transform.updateMatrix()
    mesh.setMatrixAt(mesh.count++, transform.matrix)
    transform.position.y += 0.023
    transform.scale.set((wild ? 0.69 : 0.78) * scale, 1, (wild ? 1.48 : 0.64) * scale)
    transform.updateMatrix()
    shade.setMatrixAt(shade.count++, transform.matrix)
    return true
  }
  // Rotate about an anatomical pivot, then inherit the upstream joint.
  function hinge(
    index: number,
    parent: number,
    x: number,
    y: number,
    z: number,
    pitch: number,
    yaw = 0,
    roll = 0,
  ) {
    const m = bones[index].makeRotationFromEuler(rotation.set(pitch, yaw, roll))
    pivot.set(x, y, z)
    offset.copy(pivot).applyMatrix4(m)
    m.setPosition(pivot.sub(offset))
    if (parent >= 0) m.premultiply(bones[parent])
  }
  function store(count: number) {
    const first = (shade.count - 1) * joints * 16
    for (let i = 0; i < count; i++) bones[i].toArray(data, first + i * 16)
  }
  function person(
    role: Citizen,
    x: number,
    y: number,
    z: number,
    yaw: number,
    scale: number,
    t: number,
    phase: number,
    walk: number,
    wave = 0,
    bow = 0,
  ) {
    if (!place(role, x, y, z, yaw, scale, false)) return
    const swing = sin(phase) * walk,
      breath = sin(t * 2.3 + x)
    hinge(0, -1, 0, 0.36, 0, 0.035 * walk + 0.17 * bow, 0.055 * swing, 0.018 * swing)
    hinge(
      1,
      0,
      0,
      0.68,
      0,
      0.036 * breath + 0.14 * bow,
      0.23 * sin(t * 0.87 + z) - 0.12 * swing,
      0.035 * wave,
    )
    for (const side of [-1, 1]) {
      const hip = side < 0 ? 2 : 4,
        arm = hip + 4
      const forward = side * swing,
        lift = Math.max(0, side * cos(phase)) * walk
      const thigh = -0.38 * forward - 0.22 * lift
      hinge(hip, -1, side * 0.068, 0.36, 0, thigh)
      hinge(hip + 1, hip, side * 0.068, 0.19, 0.01, 0.62 * lift)
      const greet = side < 0 ? wave : 0
      const carrying = side > 0 && role !== 'king' && role !== 'guard'
      hinge(
        arm,
        0,
        side * 0.168,
        0.62,
        0,
        forward * (carrying ? 0.12 : 0.34) - 0.63 * greet - 0.42 * bow,
        0,
        side * (0.055 + greet * 1.45),
      )
      hinge(
        arm + 1,
        arm,
        side * 0.191,
        0.466,
        0.005,
        -0.07 - 0.22 * bow - greet * 0.63,
        0,
        side * greet * (0.84 + 0.23 * sin(t * 6)),
      )
    }
    hinge(10, 0, 0, 0.625, 0, 0.033 * breath)
    store(11)
  }
  function deer(
    role: Animal,
    x: number,
    y: number,
    z: number,
    yaw: number,
    scale: number,
    t: number,
    phase: number,
    pace: number,
    graze: number,
    pitch: number,
    roll: number,
  ) {
    if (!place(role, x, y, z, yaw, scale, true, pitch, roll)) return
    const look = sin(t * 1.26 + z) * (0.32 - 0.27 * graze)
    hinge(0, -1, 0, 0.53, 0, 0.016 * sin(phase * 2) * pace)
    hinge(
      1,
      0,
      0,
      0.58,
      0.24,
      (role === 'fawn' ? 2.22 : 2.1) * graze + 0.047 * sin(t * 1.9) * (1 - graze),
      look * 0.42,
    )
    hinge(2, 1, 0, 0.9, 0.43, -(role === 'fawn' ? 0.74 : 0.62) * graze + 0.05 * cos(t * 4.6) * graze, look)
    for (const side of [-1, 1]) {
      const flick = Math.pow(Math.max(0, cos(3.2 * t + side * 1.7)), 10)
      hinge(
        side < 0 ? 3 : 4,
        2,
        side * 0.066,
        0.982,
        0.407,
        -0.32 * flick,
        0.19 * side * flick,
        side * 0.05 * sin(t * 3),
      )
      for (const front of [true, false]) {
        const j = (front ? 7 : 11) + (side === 1 ? 2 : 0)
        const cycle = phase + (front ? 0 : PI + 0.57) + (side === 1 ? PI : 0)
        const swing = sin(cycle) * pace,
          lift = Math.max(0, cos(cycle)) * pace
        const flex = front ? 1 : -1
        hinge(
          j,
          -1,
          side * 0.084,
          0.505,
          front ? 0.22 : -0.22,
          -0.29 * swing - 0.22 * flex * lift + side * flex * 0.092 * (1 - pace),
        )
        hinge(j + 1, j, side * 0.084, 0.25, front ? 0.23 : -0.27, 0.52 * flex * lift)
      }
    }
    if (winter.value) bones[5].makeScale(0, 0, 0).setPosition(0, 0.53, 0)
    else bones[5].copy(bones[2])
    hinge(6, 0, 0, 0.615, -0.357, 0.13 * sin(t * 2), 0.34 * sin(4 * t))
    store(15)
  }
  function end() {
    if (shade.count > palette.value.image.height) {
      palette.value.dispose()
      palette.value = atlas(Math.min(maxActors, THREE.MathUtils.ceilPowerOfTwo(shade.count)))
    }
    if (shade.count) palette.value.needsUpdate = true
    for (const mesh of batches.values()) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      const attr = mesh.geometry.attributes.actor as THREE.InstancedBufferAttribute
      for (const a of [mesh.instanceMatrix, attr]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, a.itemSize * mesh.count)
        a.needsUpdate = true
      }
    }
    shade.instanceMatrix.clearUpdateRanges()
    shade.instanceMatrix.addUpdateRange(0, shade.count * 16)
    shade.instanceMatrix.needsUpdate = true
  }
  return { begin, person, deer, end }
}
export type Cast = ReturnType<typeof createCast>
