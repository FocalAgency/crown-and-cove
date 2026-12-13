import { createSky, createBeacon } from './sky'
import * as THREE from 'three'

export type Weather = 'clear' | 'golden' | 'mist' | 'rain'

const presets = {
  clear: {
    direction: [-49, 48, -8],
    sunlight: 0xfff0d9,
    power: 2.85,
    sky: 0xe2f3ff,
    ground: 0xc1b7b2,
    fill: 1.63,
    haze: 0x95cddf,
  },
  golden: {
    direction: [-49, 25, -31],
    sunlight: 0xffad59,
    power: 4.35,
    sky: 0xffcddd,
    ground: 0xb28795,
    fill: 1.6,
    haze: 0xffc38b,
  },
  mist: {
    direction: [-36, 62, 18],
    sunlight: 0xfff4de,
    power: 1.05,
    sky: 0xdceaf5,
    ground: 0x98acbb,
    fill: 2.02,
    haze: 0xd7e9ec,
  },
  rain: {
    direction: [22, 62, -33],
    sunlight: 0xc0def4,
    power: 1.3,
    sky: 0xb2c9ed,
    ground: 0x828394,
    fill: 1.68,
    haze: 0x88a2b7,
  },
}

// Six gliding gulls in a single batch. Each wing has a bent elbow and a swept tip.
function makeGulls(sample: (x: number, z: number) => number) {
  const geometry = new THREE.BufferGeometry()
  const count = 6
  const xyz = new THREE.BufferAttribute(new Float32Array(count * 2 * 12 * 3), 3)
  xyz.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', xyz)
  const shades = new Float32Array(xyz.count * 3)
  for (let i = 0; i < xyz.count; i++) {
    const tip = i % 12 === 8
    shades.set(tip ? [0.05, 0.07, 0.09] : [1, 0.98, 0.92], i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(shades, 3))
  const flock = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  )
  flock.name = 'Terns over the inlet'
  flock.frustumCulled = false

  function update(t: number) {
    let index = 0
    for (let i = 0; i < count; i++) {
      const phase = 0.22 * t + i * 0.67
      const x = 6 * Math.cos(phase)
      const z = -21 + (5 + i * 0.46) * Math.sin(phase)
      const y = Math.max(9 + i * 0.63 + 0.75 * Math.cos(phase * 2), sample(x, z) + 2.3)
      const angle = phase + 0.16
      const dx = Math.cos(angle),
        dz = Math.sin(angle)
      const lift = 0.19 + 0.12 * Math.sin(t * 4.2 + i * 4.8) * Math.sin(phase) ** 6
      function vertex(side: number, ahead: number, height: number) {
        xyz.setXYZ(index++, x + side * dx - ahead * dz, y + height - side * 0.14, z + side * dz + ahead * dx)
      }
      for (const sign of [-1, 1]) {
        const elbow = 0.34 * sign
        vertex(0, 0.16, 0)
        vertex(elbow, 0.12, lift)
        vertex(elbow, -0.09, lift)
        vertex(0, 0.16, 0)
        vertex(elbow, -0.09, lift)
        vertex(0, -0.09, 0)
        vertex(elbow, 0.12, lift)
        vertex(elbow, -0.09, lift)
        vertex(0.74 * sign, -0.24, lift * 0.63)
        vertex(0, 0.27, 0.02)
        vertex(0.085 * sign, -0.035, 0.024)
        vertex(0, -0.26, 0.03)
      }
    }
    xyz.needsUpdate = true
  }
  return { flock, update }
}

// Position rain in world space so orbiting changes the apparent wind direction.
function makeRain() {
  const count = 6100
  const data = new Float32Array(count * 6)
  let state = 347
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
  for (let i = 0; i < data.length; i += 6) {
    const x = 150 * random() - 75,
      y = 40 * random(),
      z = 150 * random() - 75
    data.set([x, y, z, x, y, z], i)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(data, 3))
  const clock = { value: 0 }
  const rain = new THREE.LineSegments(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { clock },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float clock;
      varying float alpha;
      void main(){
        float tip = mod(float(gl_VertexID), 2.);
        float speed = 13. + 6. * fract(position.x);
        float y = mod(position.y - clock * speed, 40.);
        float h = y + tip * speed * .048;
        vec3 p = vec3(position.x - .31*h, h, position.z + .1*h);
        float viewDist = distance(cameraPosition,p);
        alpha = (.34 - .31*tip) * smoothstep(7.,29.,viewDist) * (1.-smoothstep(28.,40.,y));
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }`,
      fragmentShader: `
      varying float alpha;
      void main(){ gl_FragColor=vec4(.84,.94,1.,alpha); }`,
    }),
  )
  rain.name = 'Passing shower'
  rain.frustumCulled = false
  return { rain, clock }
}

export function createWeather(
  scene: THREE.Scene,
  sun: THREE.DirectionalLight,
  hemisphere: THREE.HemisphereLight,
  renderer: THREE.WebGLRenderer,
  sample: (x: number, z: number) => number,
) {
  const horizon = createSky(scene)
  const beacon = createBeacon(scene)
  const { rain, clock } = makeRain()
  const gulls = makeGulls(sample)
  scene.add(gulls.flock, rain)
  const fog = new THREE.Fog(0x95cddf)
  scene.fog = fog
  let mode: Weather = 'clear'
  // x, y and z select golden hour, mist and rain respectively. Zero is clear daylight.
  const uniforms = {
    seaLevel: { value: 0 },
    night: horizon.night,
    twilight: horizon.twilight,
    solar: horizon.light,
    drift: horizon.clock,
    seasonal: { value: new THREE.Vector3() },
    weatherMix: { value: new THREE.Vector3() },
    hazeColor: { value: new THREE.Color() },
    hazeRange: { value: new THREE.Vector2() },
  }

  // Keep the foreground legible even when the model is framed from far away.
  scene.onBeforeRender = (_renderer, _scene, camera) => {
    const cameraDistance = camera.position.length()
    const near = mode === 'clear' ? 900 : Math.max(1, cameraDistance - (mode === 'mist' ? 49 : 36))
    fog.near = near
    fog.far = near + (mode === 'mist' ? 116 : mode === 'rain' ? 144 : 205)
    uniforms.hazeRange.value.set(fog.near, fog.far)
  }
  function set(name: Weather) {
    mode = name
    previousHour = NaN
    const p = presets[name]
    sun.position.fromArray(p.direction)
    sun.color.setHex(p.sunlight)
    sun.intensity = p.power
    hemisphere.color.setHex(p.sky)
    hemisphere.groundColor.setHex(p.ground)
    hemisphere.intensity = p.fill
    fog.color.setHex(p.haze)
    renderer.setClearColor(p.haze)
    uniforms.hazeColor.value.copy(fog.color).convertLinearToSRGB()
    uniforms.weatherMix.value.set(+(name === 'golden'), +(name === 'mist'), +(name === 'rain'))
    rain.visible = name === 'rain'
    gulls.flock.visible = !rain.visible
    renderer.shadowMap.needsUpdate = true
  }

  function update(seconds: number, reduced: boolean) {
    const time = reduced ? 0 : seconds
    if (rain.visible) {
      rain.geometry.setDrawRange(0, reduced ? 2800 : Infinity)
      clock.value = time
    } else gulls.update(time)
  }
  const blend = THREE.MathUtils.smoothstep
  const shade = new THREE.Color()
  const direction = new THREE.Vector3()
  let previousHour = NaN
  function environment(
    hour: number,
    season: 'summer' | 'spring' | 'autumn' | 'winter',
    seaLevel: number,
    seconds: number,
  ) {
    const p = presets[mode]
    const daylight = Math.cos(((hour - 12) * Math.PI) / 12)
    const night = 1 - blend(daylight, -0.31, 0.18)
    const twilight = 1 - blend(Math.abs(daylight - 0.07), 0, 0.5)
    const angle = ((hour - 13) * Math.PI) / 12
    direction.fromArray(p.direction).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle)
    direction.y = p.direction[1] * (0.28 + 0.72 * blend(Math.abs(daylight), 0, 0.95))
    // Limit shadow-map regeneration during accelerated time while colors vary continuously.
    if (!(Math.abs(previousHour - hour) < 0.035)) {
      if (sun.position.distanceToSquared(direction) > 0.0001) renderer.shadowMap.needsUpdate = true
      sun.position.copy(direction)
      previousHour = hour
    }
    sun.intensity = THREE.MathUtils.lerp(p.power * (1 - 0.16 * twilight), 1.14, night)
    sun.color.setHex(p.sunlight).lerp(shade.setHex(0xff9a44), twilight).lerp(shade.setHex(0x94caff), night)
    hemisphere.color.setHex(p.sky).lerp(shade.setHex(0xffc5b3), twilight).lerp(shade.setHex(0x7997e0), night)
    hemisphere.groundColor.setHex(p.ground).lerp(shade.setHex(0x764ba6), night)
    hemisphere.intensity = THREE.MathUtils.lerp(p.fill, 0.85, night)
    fog.color.setHex(p.haze).lerp(shade.setHex(0xffaa85), twilight).lerp(shade.setHex(0x294574), night)
    uniforms.hazeColor.value.copy(fog.color).convertLinearToSRGB()
    uniforms.seaLevel.value = seaLevel
    uniforms.seasonal.value.set(+(season === 'spring'), +(season === 'autumn'), +(season === 'winter'))
    horizon.clock.value = seconds
    horizon.night.value = night
    horizon.twilight.value = twilight
    horizon.light.value.copy(direction).normalize()
    horizon.snow.value = uniforms.seasonal.value.z
    horizon.cloud.value = mode === 'mist' ? 0.95 : mode === 'rain' ? 0.84 : 0
    horizon.horizon.value.copy(uniforms.hazeColor.value)
    gulls.flock.visible = night < 0.8 && !rain.visible
    beacon(seconds, night)
  }
  set('clear')
  environment(13, 'summer', 0, 0)
  return { uniforms, set, update, environment }
}
