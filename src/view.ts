import { createCast } from './actors'
import type { Models } from './models'
import { lanes } from './fields'
import { createStandard } from './standard'
import { createHydro } from './hydro'
import { createEcology } from './ecology'
import { seaLevel } from './simulation'
import { createStructures } from './structures'
import { createWeather } from './weather'
import * as THREE from 'three'
import { N, type World } from './world'
import { createNature } from './nature'
import { makeGroundTile } from './ground'
import { bump, land, sea, shared } from './shaders'

export function createView(canvas: HTMLCanvasElement, world: World, models: Models) {
  const { h, sand, trees, e } = world
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 0.3, 1200)
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.setClearColor(0x95cddf)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const sun = new THREE.DirectionalLight(0xfff0d9, 2.85)
  sun.position.set(-49, 48, -8)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -54, right: 54, top: 54, bottom: -54, near: 5, far: 155 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.setScalar(innerWidth < 1000 ? 1536 : 3072)
  sun.shadow.bias = -0.00013
  sun.shadow.normalBias = 0.041
  const sky = new THREE.HemisphereLight(0xe2f3ff, 0xc1b7b2, 1.63)
  scene.add(sun, sky)
  const weather = createWeather(scene, sun, sky, renderer, e.sample)
  weather.set(world.weather)
  const village = new THREE.Scene()
  scene.add(village)
  const standard = createStandard(village, world)
  const cast = createCast(scene, models)
  const structures = createStructures(village, e.sample, standard.castles, models, cast)
  let random = 5713
  const data = Uint8Array.from({ length: 256 ** 2 }, () => {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0
    return random >>> 24
  })
  const grain = new THREE.DataTexture(data, 256, 256, THREE.RedFormat)
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping
  grain.magFilter = THREE.LinearFilter
  grain.minFilter = THREE.LinearMipmapLinearFilter
  grain.generateMipmaps = true
  grain.needsUpdate = true
  // Fallback to filterable half floats on GPUs without linear float sampling.
  const packed = renderer.extensions.has('OES_texture_float_linear') ? null : new Uint16Array(h.length)
  const depth = new THREE.DataTexture(
    packed ?? h,
    N,
    N,
    THREE.RedFormat,
    packed ? THREE.HalfFloatType : THREE.FloatType,
  )
  depth.minFilter = depth.magFilter = THREE.LinearFilter
  const cursor = new THREE.Vector3(0, 0, -10),
    ink = new THREE.Vector3(0.89, 1, 0.94)
  const common = {
    ...weather.uniforms,
    cursor: { value: cursor },
    ink: { value: ink },
    grain: { value: grain },
  }
  const time = { value: 0 }
  const geometry = new THREE.PlaneGeometry(100, 100, N - 1, N - 1).rotateX(-Math.PI / 2)
  geometry.setAttribute('paint', new THREE.BufferAttribute(sand, 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 78)
  const occlusion = new Float32Array(h.length)
  geometry.setAttribute('shade', new THREE.BufferAttribute(occlusion, 1))
  const material = new THREE.MeshLambertMaterial()
  const laneMap = { value: lanes() }
  const enclosed = { value: 0 }
  const groundTile = makeGroundTile()
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, common, { groundTile: { value: groundTile }, laneMap, enclosed })
    const vars =
      'uniform sampler2D groundTile,laneMap;uniform float enclosed; varying vec3 surface, up; varying float mask, ao, riverEdge;\n'
    shader.vertexShader =
      vars +
      'attribute float paint, shade, bank;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsurface=position; up=normal; mask=paint; ao=shade;riverEdge=bank;',
      )
    shader.fragmentShader =
      shared +
      vars +
      shader.fragmentShader
        .replace('#include <color_fragment>', land)
        .replace('#include <normal_fragment_maps>', bump)
        .replace(
          '#include <colorspace_fragment>',
          '#include <colorspace_fragment>\ngl_FragColor.rgb=preview(gl_FragColor.rgb,surface.xz);',
        )
  }
  const terrain = new THREE.Mesh(geometry, material)
  terrain.castShadow = terrain.receiveShadow = true
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { ...common, time, depthMap: { value: depth } },
      vertexShader:
        'varying vec3 surface; void main(){surface=position;surface.y=modelMatrix[3].y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: sea,
    }),
  )
  scene.add(terrain, water)
  const hydro = createHydro(scene, world)
  geometry.setAttribute('bank', hydro.banks)
  const ecology = createEcology(scene, world, cast, models)
  const nature = createNature(scene, h, sand, trees, e.sample, hydro.level, models)
  const pins = new THREE.InstancedMesh(
    new THREE.TorusGeometry(0.61, 0.095, 6, 24).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x9dfce9, depthTest: false, transparent: true }),
    12,
  )
  pins.count = 0
  pins.frustumCulled = false
  pins.visible = false
  pins.renderOrder = 10
  scene.add(pins)
  function sync(full: boolean) {
    focus = null
    const pos = geometry.attributes.position,
      normal = geometry.attributes.normal
    const a = pos.array,
      b = normal.array
    occlusion.fill(1)
    // Soft radial contact shadows around trunks.
    for (let i = 0; i < h.length; i++) {
      if (trees[i]) {
        for (let r = -4; r <= 4; r++)
          for (let c = -4; c <= 4; c++) {
            const d = r * r + c * c
            if (d <= 16) occlusion[i + r * N + c] *= 1 - 0.57 * (1 - d / 16) ** 2
          }
      }
      const bowl = (h[i + 5] + h[i - 5] + h[i + 5 * N] + h[i - 5 * N]) * 0.25 - h[i]
      if (bowl > 0) occlusion[i] *= 1 - Math.min(0.42, bowl * 0.46)
      if (packed) packed[i] = THREE.DataUtils.toHalfFloat(h[i])
      a[i * 3 + 1] = h[i]
      const dx = (h[i - 1] ?? h[i]) - (h[i + 1] ?? h[i])
      const dz = (h[i - N] ?? h[i]) - (h[i + N] ?? h[i])
      const inv = 1 / Math.sqrt(dx * dx + dz * dz + 0.625 ** 2)
      b[i * 3] = dx * inv
      b[i * 3 + 1] = 0.625 * inv
      b[i * 3 + 2] = dz * inv
    }
    // A broad, soft contact at the foot of each keep persists in the
    // shade, where a directional shadow cannot ground the walls.
    for (const { kind, a, b, royal } of world.parts) {
      if (kind !== 'castle') continue
      const yaw = Math.atan2(b.x - a.x, b.z - a.z),
        s = Math.sin(yaw),
        c = Math.cos(yaw)
      const gx = Math.round((a.x + 50) * 3.2),
        gz = Math.round((a.z + 50) * 3.2)
      for (let j = Math.max(0, gz - 10); j <= Math.min(N - 1, gz + 10); j++)
        for (let i = Math.max(0, gx - 10); i <= Math.min(N - 1, gx + 10); i++) {
          const u = i / 3.2 - 50 - a.x,
            v = j / 3.2 - 50 - a.z
          const x = Math.abs(c * u - s * v),
            z = Math.abs(s * u + c * v)
          const edge = Math.min(Math.max(x, z) - 1.64, Math.hypot(x - 1.5, z - 1.5) - 0.55)
          occlusion[j * N + i] *= 0.24 + 0.76 * THREE.MathUtils.smoothstep(edge, -0.05, 0.72)
          if (royal) {
            const verge = Math.max(
              Math.abs(c * u - s * v - 0.9) - 2.12,
              Math.abs(s * u + c * v - 2.45) - 0.66,
            )
            occlusion[j * N + i] *= 0.54 + 0.46 * THREE.MathUtils.smoothstep(verge, 0, 0.45)
          }
        }
    }
    geometry.attributes.shade.needsUpdate = true
    pos.needsUpdate = normal.needsUpdate = geometry.attributes.paint.needsUpdate = true
    depth.needsUpdate = true
    structures.update(world.parts)
    if (full) {
      hydro.rebuild(world.springs)
      pins.count = world.springs.length
      world.springs.forEach(({ x, z }, i) =>
        pins.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, e.sample(x, z) + 0.23, z)),
      )
      pins.instanceMatrix.needsUpdate = true
      structures.rebuild(world.seed)
      ecology.rebuild()
    }
    enclosed.value = Number(world.seed === 2471)
    standard.sync()
    nature.update(world.seed, e.lightX(), e.lightZ(), full, world.parts)
    renderer.shadowMap.needsUpdate = true
  }
  const raycaster = new THREE.Raycaster(),
    ndc = new THREE.Vector2(),
    point = new THREE.Vector3()
  function pick(x: number, y: number) {
    ndc.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2)
    raycaster.setFromCamera(ndc, camera)
    const { origin: o, direction: d } = raycaster.ray
    const hit = e.pick(o.x, o.y, o.z, d.x, d.y, d.z)
    if (hit < 0) return null
    raycaster.ray.at(hit, point)
    return { x: point.x, z: point.z }
  }
  let focus: { x: number; y: number; at: number; target: THREE.Vector3 } | null = null
  let yaw = 0,
    pitch = 0.61,
    zoom = 1
  const center = new THREE.Vector3(0, 0.25, 0)
  // Shift the projection, keeping the full-bleed ocean and raycasts in one viewport.
  let gutter = 0,
    lift = 0,
    span = 0
  const centerX = () => (innerWidth + gutter) / 2
  const centerY = () => innerHeight / 2 - lift
  function updateCamera() {
    const radius = span / (2 * Math.tan((camera.fov * Math.PI) / 360)) / zoom
    camera.position.setFromSphericalCoords(radius, Math.PI / 2 - pitch, yaw).add(center)
    const eye = camera.position
    if (Math.max(Math.abs(eye.x), Math.abs(eye.z)) < 50) eye.y = Math.max(eye.y, e.sample(eye.x, eye.z) + 1.8)
    camera.lookAt(center)
    camera.updateMatrixWorld()
  }
  function resize() {
    focus = null
    if (document.body.classList.contains('intro')) {
      // The portrait title sits below the island. Keep the world clear of the copy.
      const widthSpan = (106 * innerHeight) / innerWidth
      const portrait = innerWidth <= innerHeight
      gutter = portrait ? 0 : Math.round(innerWidth * 0.345)
      lift = portrait ? Math.round(innerHeight * 0.22) : 0
      span = Math.max(60, widthSpan, (88 * innerHeight) / (innerWidth - gutter))
    } else {
      // Only the permanent rail reserves space. Popovers must leave the island in place.
      const edge = document.querySelector('.editor .tools')?.getBoundingClientRect().right ?? 0
      gutter = Math.min(innerWidth / 2, Math.round(edge))
      lift = 0
      const clearHeight = Math.max(innerHeight / 2, innerHeight - 80)
      span = Math.max(62, (94 * innerHeight) / (innerWidth - gutter), (53 * innerHeight) / clearHeight)
    }
    camera.setViewOffset(innerWidth, innerHeight, -gutter / 2, lift, innerWidth, innerHeight)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65, Math.sqrt(3500000 / (innerWidth * innerHeight))))
    renderer.setSize(innerWidth, innerHeight, false)
    updateCamera()
  }
  function reset() {
    focus = null
    yaw = 0
    pitch = 0.61
    zoom = 1
    center.set(0, 0.25, 0)
    updateCamera()
  }
  function orbit(dx: number, dy: number) {
    focus = null
    yaw -= dx * 0.006
    pitch = THREE.MathUtils.clamp(pitch + dy * 0.006, 0.19, 1.555)
    updateCamera()
    return yaw
  }
  function magnify(factor: number, x = centerX(), y = centerY()) {
    const before = zoom
    zoom = THREE.MathUtils.clamp(zoom * factor, 0.68, 14)
    if (before === zoom) return
    if (zoom > before) {
      // Many trackpad events describe one gesture. Lock the world target throughout.
      const at = performance.now()
      if (!focus || at - focus.at > 500 || Math.hypot(x - focus.x, y - focus.y) > 6) {
        const p = pick(x, y)
        focus = p
          ? { x, y, at, target: new THREE.Vector3(p.x, Math.max(0.25, e.sample(p.x, p.z)), p.z) }
          : null
      }
      if (focus) {
        focus.at = at
        center.lerp(focus.target, 1 - Math.pow(before / zoom, 1.85))
        center.x = THREE.MathUtils.clamp(center.x, -39, 39)
        center.z = THREE.MathUtils.clamp(center.z, -39, 39)
      }
    } else {
      focus = null
      // Return smoothly to the full island, even from a summit at the edge.
      const k = before > 1 ? Math.max(0, zoom - 1) / (before - 1) : 0
      center.set(center.x * k, 0.25 + (center.y - 0.25) * k, center.z * k)
    }
    updateCamera()
  }
  async function prepare() {
    renderer.initTexture(grain)
    renderer.initTexture(groundTile)
    renderer.initTexture(laneMap.value)
    renderer.initTexture(depth)
    await renderer.compileAsync(scene, camera)
  }
  function render(seconds: number) {
    weather.update(seconds, seconds === 0)
    const { hour, season, day } = world.climate
    const level = seaLevel(world)
    e.setSea(level)
    water.position.y = level
    weather.environment(hour, season, level, seconds)
    const night = weather.uniforms.night.value
    hydro.update(seconds, level, night)
    standard.update(seconds, level)
    nature.season(season)
    cast.begin(camera, season)
    ecology.update(seconds, level, night, season)
    structures.updateTime(seconds, day + hour / 24, level, night, world.weather)
    cast.end()
    time.value = seconds
    renderer.render(scene, camera)
  }
  resize()
  sync(true)
  return {
    weather,
    hydro,
    pins,
    structures,
    pickPart: () => structures.pick(raycaster),
    cursor,
    ink,
    centerX,
    centerY,
    pick,
    sync,
    resize,
    prepare,
    render,
    reset,
    orbit,
    magnify,
  }
}
