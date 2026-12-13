import type { Cast } from './actors'
import type { Models } from './models'
import { nearBank } from './fields'
import * as THREE from 'three'
import type { World } from './world'

type Site = { x: number; z: number; phase: number }
const { sin, cos } = Math
const tau = Math.PI * 2

// A batch of ellipsoids shared by the moving bodies, articulated limbs and plants.
function makeBatch(scene: THREE.Scene, name: string, capacity: number, detail = 0) {
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, detail),
    new THREE.MeshLambertMaterial({ flatShading: detail === 0 }),
    capacity,
  )
  mesh.count = 0
  mesh.frustumCulled = false
  mesh.name = name
  mesh.receiveShadow = true
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  scene.add(mesh)
  const matrix = new THREE.Matrix4(),
    local = new THREE.Object3D(),
    origin = new THREE.Object3D()
  const color = new THREE.Color()
  function pose(x: number, y: number, z: number, yaw = 0, pitch = 0) {
    origin.position.set(x, y, z)
    origin.rotation.set(pitch, yaw, 0, 'YXZ')
    origin.updateMatrix()
  }
  function body(
    paint: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    pitch = 0,
    yaw = 0,
    roll = 0,
  ) {
    const i = mesh.count++
    local.position.set(x, y, z)
    local.rotation.set(pitch, yaw, roll, 'YXZ')
    local.scale.set(w, h, d)
    local.updateMatrix()
    mesh.setMatrixAt(i, matrix.multiplyMatrices(origin.matrix, local.matrix))
    mesh.setColorAt(i, color.setHex(paint))
  }
  function flush() {
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
  return { mesh, pose, body, flush }
}

export function createEcology(scene: THREE.Scene, world: World, cast: Cast, models: Models) {
  const whales = makeBatch(scene, 'Minke whales and grey seals', 180, 1)
  const flowers = makeBatch(scene, 'Wildflowers', 48 * 9 * 5 + 300)
  // The fish share one draw. Vary each tail beat and fan the paired fins
  // around the hinges authored in Blender, before projecting through water.
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  })
  material.forceSinglePass = true
  const fish = new THREE.InstancedMesh(models.mackerel, material, 72)
  fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  fish.frustumCulled = false
  fish.name = 'Atlantic mackerel shoals'
  scene.add(fish)
  const swimmer = new THREE.Object3D()
  const tide = { value: 0 },
    clock = { value: 0 }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { tide, clock })
    shader.fragmentShader =
      'varying float glint,submerged;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      diffuseColor.a*=1.-.27*smoothstep(.09,.64,submerged);
      diffuseColor.rgb+=vec3(.14,.23,.22)*glint;`,
      )
    shader.vertexShader =
      'varying float glint,submerged; attribute float joint; uniform float tide, clock;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
        #include <beginnormal_vertex>
        float beat=clock*10.+instanceMatrix[3].y*13.+instanceMatrix[3].x;
        float side=joint==2.?-1.:1.;
        float a=joint==1.?.41*sin(beat):joint>=2.?side*.20*sin(beat*.54):0.;
        mat2 bend=mat2(cos(a),-sin(a),sin(a),cos(a));
        vec2 hinge=joint==1.?vec2(0.,-.145):vec2(side*.041,.137);
        objectNormal.xz=bend*objectNormal.xz;`,
        )
        .replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        transformed.xz=hinge+bend*(position.xz-hinge);`,
        )
        .replace(
          '#include <project_vertex>',
          `
        vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
        submerged=max(0.,tide-mvPosition.y);
        glint=0.;
        if(cameraPosition.y>tide){
          float depth=tide-mvPosition.y;
          mvPosition.xz+=(cameraPosition.xz-mvPosition.xz)*(.73*depth/max(cameraPosition.y-tide+depth,1.));
          vec2 wave=sin(mvPosition.xz*vec2(13.,18.)+mvPosition.zx*7.+clock*vec2(1.5,-2.1));
          mvPosition.xz+=wave*min(depth,.56)*.027;
          mvPosition.y=tide+.017-depth*.012;
          vec3 view=normalize(cameraPosition-mvPosition.xyz);
          float flank=abs(dot(view,normalize(instanceMatrix[0].xyz)));
          float silver=smoothstep(.61,.91,flank)*smoothstep(.04,.68,cos(beat*.42));
          glint=(.33*smoothstep(.49,.93,wave.x*.61+wave.y*.39)+silver)*(1.-depth);
          vColor.rgb*=1.-.45*smoothstep(.0,.05,position.y);
          vColor.rgb=mix(vColor.rgb*vec3(.61,.96,1.),vec3(.008,.145,.195),clamp(depth*.76,.06,.47));
        }
        mvPosition=modelViewMatrix*mvPosition;
        gl_Position=projectionMatrix*mvPosition;
      `,
        )
  }
  const { sample } = world.e
  const deer: Site[] = [],
    shoals: Site[] = [],
    meadow: Site[] = []
  let seed = 0
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const grid = (x: number, z: number) => Math.round((x + 50) * 3.2) + 321 * Math.round((z + 50) * 3.2)
  function field(x: number, z: number) {
    const h = sample(x, z),
      k = grid(x, z)
    return (
      h > 1.1 &&
      (x - world.e.lightX()) ** 2 + (z - world.e.lightZ()) ** 2 > 6.25 &&
      (world.seed !== 2471 || !nearBank(x, z)) &&
      h < 5.8 &&
      world.sand[k] < 0.2 &&
      !world.trees[k] &&
      Math.abs(sample(x + 0.38, z) - sample(x - 0.38, z)) +
        Math.abs(sample(x, z + 0.38) - sample(x, z - 0.38)) <
        0.52
    )
  }
  // Nature rebuilds its rocks just after ecology. Pick broad, low skerries
  // once on the next frame, then follow the matrices as terrain is edited.
  let rocks: THREE.InstancedMesh | undefined
  const skerries: number[] = []
  function findSkerries() {
    rocks = scene.getObjectByName('Rocks') as THREE.InstancedMesh | undefined
    if (!rocks) return
    const m = rocks.instanceMatrix.array
    for (let i = 0; i < rocks.count * 16 && skerries.length < 5; i += 16) {
      const x = m[i + 12],
        z = m[i + 14],
        y = m[i + 13]
      if (y > 0.25 || y < -0.65 || y + 0.71 * m[i + 5] < 0.14 || Math.hypot(m[i], m[i + 2]) < 0.82) continue
      if (skerries.some((j) => Math.hypot(m[j + 12] - x, m[j + 14] - z) < 4)) continue
      skerries.push(i)
    }
  }
  let previousSeason = ''
  function rebuild() {
    skerries.length = deer.length = shoals.length = meadow.length = 0
    rocks = undefined
    seed = world.seed ^ 0x67ab
    for (let i = 0; i < 1800; i++) {
      const x = random() * 80 - 40,
        z = random() * 58 - 29,
        phase = random() * tau
      const h = sample(x, z)
      if (
        h < -1.05 &&
        h > -2.1 &&
        shoals.length < 9 &&
        shoals.every((s) => (s.x - x) ** 2 + (s.z - z) ** 2 > 20)
      ) {
        shoals.push({ x, z, phase })
      }
      if (!field(x, z)) continue
      if (meadow.length < 48) meadow.push({ x, z, phase })
      if (deer.length >= 7 || deer.some((a) => (a.x - x) ** 2 + (a.z - z) ** 2 < 9)) continue
      if (
        world.parts.some(
          (p) => Math.hypot(p.a.x - x, p.a.z - z) < 3.5 || Math.hypot(p.b.x - x, p.b.z - z) < 3.5,
        )
      )
        continue
      let valid = true
      for (let t = 0; t < tau; t += 0.45)
        if (!field(x + cos(t) * 1.15, z + sin(t) * 0.71)) {
          valid = false
          break
        }
      if (valid) deer.push({ x, z, phase })
    }
    previousSeason = ''
  }
  function bloom(season: string) {
    flowers.mesh.count = 0
    seed = world.seed ^ 781933
    for (const s of meadow) {
      const colors =
        season === 'spring'
          ? [0xe98ba5, 0xf2cb4d, 0xf3f0fb, 0x9580bc]
          : season === 'autumn'
            ? [0xb27894, 0x926997, 0xd1a447]
            : [0xffda51, 0xffea90, 0xfff7df]
      const petal = colors[Math.floor(random() * colors.length)]
      for (let i = 0; i < 9; i++) {
        const x = s.x + random() * 1.7 - 0.85,
          z = s.z + random() * 1.5 - 0.75
        if (!field(x, z)) continue
        flowers.pose(x, sample(x, z), z, s.phase + i)
        const stem = season === 'autumn' ? 0x867537 : 0x618031
        const height = 0.11 + 0.052 * cos(i + s.phase)
        flowers.body(stem, 0, height - 0.025, 0, 0.023, height + 0.04, 0.018, 0.16)
        flowers.body(stem, 0.046, 0.093, 0, 0.031, 0.117, 0.036, 0, 0, -0.67)
        if (i % 3 || season === 'spring') {
          const h = height * 2
          flowers.body(petal, 0, h, 0.02, 0.082, 0.027, 0.046, 0.15)
          flowers.body(petal, 0, h, 0.02, 0.043, 0.027, 0.081, 0.15)
          flowers.body(0xe4a03d, 0, h + 0.022, 0.02, 0.03, 0.022, 0.03)
        }
      }
    }
    // Salt-tolerant tufts and sea thrift on the castle approach.
    const keep = world.parts.find((p) => p.kind === 'castle' && p.royal)
    if (keep) {
      const yaw = Math.atan2(keep.b.x - keep.a.x, keep.b.z - keep.a.z)
      for (let i = 0; i < 48; i++) {
        const u = i < 28 ? random() * 3.6 - 1.51 : -2.16 - random() * 0.86
        const v = i < 28 ? 3.16 + random() * 0.52 : random() * 3.2 - 0.94
        const x = keep.a.x + cos(yaw) * u + sin(yaw) * v,
          z = keep.a.z - sin(yaw) * u + cos(yaw) * v
        const y = sample(x, z)
        if (y < 1.32 || world.sand[grid(x, z)] > 0.4) continue
        flowers.pose(x, y, z, random() * tau)
        const h = 0.068 + random() * 0.087
        for (let j = -1; j <= 1; j++)
          flowers.body(
            j === 0 ? 0x506830 : 0x82913c,
            j * 0.05,
            h * 0.42,
            0,
            0.025,
            h,
            0.032,
            0.1,
            0,
            -j * 0.74,
          )
        if (i % 3 === 0) {
          flowers.body(0x466036, 0, h, 0, 0.013, h * 1.48, 0.016)
          flowers.body(i % 2 ? 0xe79196 : 0xeeb5aa, 0, h * 2.3, 0, 0.074, 0.068, 0.074)
          flowers.body(0xffdaa4, 0.024, h * 2.3 + 0.035, 0.016, 0.038, 0.03, 0.038)
        }
      }
    }
    flowers.mesh.visible = season !== 'winter'
    flowers.flush()
    previousSeason = season
  }

  function graze(time: number, sea: number) {
    for (const [i, site] of deer.entries()) {
      const t = time * 0.48 + site.phase,
        pace = (1 - cos(t)) * 0.5
      // The fawn follows its mother's trail with a shorter stride.
      const family = i % 3 === 1
      for (let j = 0; j <= (family ? 1 : 0); j++) {
        const angle = t - 0.98 * sin(t) - j * 1.37
        const x = site.x + 1.15 * cos(angle),
          z = site.z + 0.71 * sin(angle)
        const y = sample(x, z)
        if (y < sea + 0.11) continue
        const yaw = Math.atan2(-1.15 * sin(angle), 0.71 * cos(angle))
        const dx = sin(yaw) * 0.33,
          dz = cos(yaw) * 0.33
        const pitch = -Math.atan((sample(x + dx, z + dz) - sample(x - dx, z - dz)) / 0.66)
        const roll = Math.atan((sample(x + dz, z - dx) - sample(x - dz, z + dx)) / 0.66)
        const role = j ? 'fawn' : i % 3 === 0 ? 'buck' : 'doe'
        const graze = (1 - pace) ** 4 * (j ? 0.5 + 0.5 * cos(t * 0.5) : 1)
        cast.deer(
          role,
          x,
          y,
          z,
          yaw,
          j ? 0.63 : role === 'buck' ? 1.03 : 0.92,
          time + site.phase,
          angle * (j ? 16 : 10),
          pace,
          graze,
          pitch,
          roll,
        )
      }
    }
  }
  function swim(t: number, sea: number, night: number) {
    tide.value = sea
    clock.value = t
    fish.count = 0
    material.emissive.setRGB(0.012 * night, 0.06 * night, 0.07 * night)
    for (const a of shoals) {
      for (let i = 0; i < 8; i++) {
        const angle = t * 0.48 + a.phase - i * 0.39 + 0.055 * cos(t * 0.78 + i)
        const radius = 1 + 0.29 * sin(17 * i + a.phase)
        const x = a.x + cos(angle) * 1.64 * radius,
          z = a.z + sin(angle) * 0.94 * radius
        const clearance = sea - sample(x, z)
        if (clearance < 0.31) continue
        const yaw = Math.atan2(-sin(angle) * 1.64, cos(angle) * 0.94)
        swimmer.rotation.set(0.095 * cos(t + i), yaw + 0.086 * sin(t * 9 + i), 0.21 * sin(t * 2 + i), 'YXZ')
        swimmer.position.set(x, sea - Math.min(clearance - 0.1, 0.38 + 0.216 * sin(t * 0.65 + i * 1.75)), z)
        swimmer.scale.setScalar(
          (1.08 + 0.21 * cos(i * 15 + a.phase)) * THREE.MathUtils.smoothstep(clearance, 0.31, 0.56),
        )
        swimmer.updateMatrix()
        fish.setMatrixAt(fish.count++, swimmer.matrix)
      }
    }
    fish.instanceMatrix.clearUpdateRanges()
    fish.instanceMatrix.addUpdateRange(0, fish.count * 16)
    fish.instanceMatrix.needsUpdate = true
  }
  function bask(t: number, sea: number) {
    if (!rocks) findSkerries()
    if (!rocks) return
    const m = rocks.instanceMatrix.array
    const { pose, body } = whales
    for (const i of skerries) {
      const y = m[i + 13] + 0.71 * m[i + 5]
      if (y < sea - 0.12) continue
      pose(m[i + 12], y, m[i + 14], Math.atan2(m[i + 8], m[i + 10]))
      const look = 0.033 * sin(t * 0.81 + i)
      const grey = i % 3 ? 0x888986 : 0x696d70
      body(grey, 0, 0.132, 0, 0.207, 0.195, 0.488)
      body(grey, 0, 0.109, -0.347, 0.115, 0.116, 0.305)
      body(grey, 0, 0.278 + look, 0.297, 0.155, 0.236, 0.151, 0.448)
      body(grey, 0, 0.432 + look, 0.398, 0.138, 0.131, 0.155)
      body(0xc2b5a1, 0, 0.398 + look, 0.516, 0.108, 0.079, 0.107)
      body(0x272326, 0, 0.432 + look, 0.596, 0.047, 0.033, 0.036)
      for (const side of [-1, 1]) {
        body(0x27252a, side * 0.096, 0.46 + look, 0.487, 0.024, 0.026, 0.021)
        body(0x535558, side * 0.206, 0.045, 0.088, 0.084, 0.036, 0.211, 0, -0.53 * side)
        body(0x535558, side * 0.079, 0.117, -0.612, 0.078, 0.034, 0.175, 0, -0.48 * side)
        for (let j = 0; j < 4; j++)
          body(
            0x575958,
            side * (0.061 + 0.032 * sin(i + j)),
            0.303 - 0.003 * j * j,
            -j * 0.081,
            0.026,
            0.013,
            0.035,
            0,
            0,
            -side * 0.42,
          )
      }
    }
  }
  function surface(t: number, sea: number) {
    const { pose, body, mesh, flush } = whales
    mesh.count = 0
    bask(t, sea)
    for (let i = 0; i < 2; i++) {
      const a = 0.054 * t + i * Math.PI + 0.54
      const x = 45 * cos(a),
        z = 34 * sin(a),
        yaw = Math.atan2(-45 * sin(a), 34 * cos(a))
      const cycle = t * 0.39 + i * 3.7
      const y = sea - 0.59 + 0.53 * cos(cycle)
      if (y < sea - 0.83 || sample(x, z) > sea - 2.4) continue
      pose(x, y, z, yaw, 0.15 * sin(cycle))
      body(0x354754, 0, 0, 0.21, 0.608, 0.53, 2.22)
      body(0x374b58, 0, -0.031, 1.52, 0.513, 0.373, 1.154)
      body(0xb8c7c7, 0, -0.198, 1.076, 0.536, 0.366, 1.554)
      body(0x354754, 0, 0, -1.38, 0.357, 0.327, 1.49)
      body(0x2a3b47, 0, 0.423, -0.815, 0.066, 0.34, 0.155, -0.68)
      body(0x17232c, 0, 0.473, 1.114, 0.069, 0.025, 0.083)
      for (const side of [-1, 1]) {
        body(0x17232c, 0.478 * side, 0.025, 1.56, 0.04, 0.032, 0.046)
        body(0x344856, side * 0.741, -0.132, 0.122, 0.171, 0.079, 0.77, 0, -side * 0.676)
        body(0xd7e4de, side * 0.83, -0.13, 0.01, 0.181, 0.087, 0.132, 0, -side * 0.676)
        body(0x324957, side * 0.57, 0.136 * sin(cycle * 2), -2.8, 0.75, 0.107, 0.33, 0, side * 0.41)
      }
      const breath = (cycle + 0.37) % tau
      if (breath >= 0 && breath < 0.7)
        for (let j = 0; j < 11; j++) {
          const k = (breath - j * 0.021) / 0.48
          if (k < 0 || k > 1) continue
          body(
            0xd0f5fa,
            sin(j * 131) * k * 0.51,
            0.53 + 4 * k * (1 - k) * 1.24,
            1.54 - k * 0.52,
            0.039,
            0.089,
            0.035,
          )
        }
    }
    flush()
  }
  function update(seconds: number, seaLevel: number, night: number, season: string) {
    if (previousSeason !== season) bloom(season)
    graze(seconds, seaLevel)
    swim(seconds, seaLevel, night)
    surface(seconds, seaLevel)
  }
  return { rebuild, update }
}
