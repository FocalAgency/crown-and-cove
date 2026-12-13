import * as THREE from 'three'
import type { Point } from './structures'
import type { World } from './world'

const n = 321,
  count = n * n,
  step = 100 / (n - 1)
type Drainage = {
  hydroBegin(): void
  hydroTrace(x: number, z: number): number
  hydroPath(): number
  hydroSurface(): number
  hydroErode(): void
}

// The stream and lake mesh shares the terrain grid and triangle diagonals.
// y=depth, z=rapids and x=distance along flow in the current attribute.
const vertexShader = `
  attribute vec3 current;
  varying vec3 flow;
  varying vec3 positionWS;
  void main(){
    flow = current;
    positionWS = position;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const fragmentShader = `
  uniform float seconds, sea, night;
  varying vec3 flow;
  varying vec3 positionWS;
  float hash(vec2 p){
    vec3 f=fract(p.xyx*vec3(.1031,.1030,.0973));
    f+=dot(f,f.yzx+33.33);
    return fract((f.x+f.y)*f.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p), u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
      mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
  }
  void main(){
    if(positionWS.y<sea || flow.y<=.0)discard;
    vec2 p=positionWS.xz;
    float lake=1.-smoothstep(-1.,0.,flow.x);
    float fall=flow.z;
    float drift=flow.x-seconds*1.55;
    float wobble=noise(p*4.+seconds*.33);
    float glitter=noise(p*16.-seconds*1.08);
    float crest=noise(vec2(drift*3.4+wobble,wobble*4.));
    float ripple=mix(crest,wobble,lake);
    float shallows=flow.y+.015*(wobble-.5)+.011*(glitter-.5);
    float bank=1.-smoothstep(.003,.083,shallows);
    vec3 c=mix(vec3(.105,.75,.757),vec3(.015,.437,.586),smoothstep(.08,1.6,flow.y));
    c=mix(c,vec3(.48,.814,.71),bank*.79);
    c=mix(c,vec3(.48,.51,.36),bank*bank*(.34+.34*wobble));
    c+=.182*(ripple-.45)+.125*(glitter-.4);
    float foam=smoothstep(.45,.9,glitter*.24+ripple*.46+fall*.31+bank*.26);
    c*=1.-.26*fall*(1.-ripple);
    c*=1.-.32*smoothstep(.55,.93,bank)*(.8+.2*wobble);
    foam+=smoothstep(.82,.97,glitter)*.5;
    // Streaks stretch with the vertical drop and break into spray at the foot.
    float drop=positionWS.y*2.3+seconds*3.8;
    float strand=noise(p*vec2(20.,13.)+vec2(.4*wobble,.35*drop));
    float spray=noise(vec2(dot(p,vec2(24.,14.)),drop*2.1+strand));
    c=mix(c,vec3(.37,.632,.677)+.25*strand,fall*.84);
    float white=smoothstep(.34,.77,.51*strand+.24*spray+.25*ripple);
    foam=mix(foam,white,fall);
    c=mix(c,vec3(.94,1.,.99),clamp(foam+.15*fall,0.,1.));
    gl_FragColor=vec4(c*mix(vec3(1.),vec3(.23,.37,.53),night),1.);
  }
`

export function createHydro(scene: THREE.Scene, world: World) {
  const engine = world.e as typeof world.e & Drainage
  const water = new Float32Array(engine.memory.buffer, engine.hydroSurface(), count)
  const path = new Int32Array(engine.memory.buffer, engine.hydroPath(), count)
  // Share a soft bank mask with the dry terrain. Only regenerate this
  // after the drainage solver runs, including after Undo or removing a spring.
  const banks = new THREE.BufferAttribute(new Uint8Array(count), 1, true)
  const time = { value: 0 },
    sea = { value: 0 },
    night = { value: 0 }
  const geometry = new THREE.BufferGeometry()
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { seconds: time, sea, night },
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
    }),
  )
  mesh.name = 'Freshwater'
  mesh.frustumCulled = false
  scene.add(mesh)
  const mistPoints = new Float32Array(256 * 3)
  const mistGeometry = new THREE.BufferGeometry()
  const drops = new THREE.BufferAttribute(mistPoints, 3)
  mistGeometry.setAttribute('position', drops)
  const mist = new THREE.Points(
    mistGeometry,
    new THREE.ShaderMaterial({
      uniforms: { seconds: time, sea, night },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float seconds,sea;
      varying float density;
      void main(){
        float id=float(gl_VertexID);
        float t=fract(seconds*1.3+id*.618);
        float a=id*2.39996;
        vec3 p=position+vec3(cos(a)*.42,.54*(1.-abs(t*2.-1.)),sin(a)*.42)*t;
        vec4 view=modelViewMatrix*vec4(p,1.);
        density=(1.-t)*step(sea,p.y);
        gl_PointSize=clamp(330./max(1.,-view.z),1.,18.);
        gl_Position=projectionMatrix*view;
      }`,
      fragmentShader: `
      uniform float night;
      varying float density;
      void main(){
        float opacity=1.-smoothstep(.15,.5,distance(gl_PointCoord,vec2(.5)));
        gl_FragColor=vec4(.94,.98,1.,opacity*density*(.88-night*.6));
      }`,
    }),
  )
  mist.frustumCulled = false
  mist.name = 'Falls spray'
  scene.add(mist)
  const station = new Float32Array(count),
    fall = new Float32Array(count)
  const ids = new Int32Array(count)
  let metres = 0

  // Nearest-centre interpolation across the width of the stream keeps wavelets
  // travelling along bends and accelerates the texture over steep drops.
  function trace(spring: Point, dropCount: number) {
    const steps = engine.hydroTrace(spring.x, spring.z)
    let s = 0
    for (let k = 0; k < steps; k++) {
      const i = path[k],
        prev = path[Math.max(0, k - 1)],
        next = path[Math.min(steps - 1, k + 1)]
      if (weight[i] === 1) break
      const x = i % n,
        z = (i / n) | 0
      const dx = (next % n) - (prev % n),
        dz = ((next / n) | 0) - ((prev / n) | 0)
      const dy = Math.max(0, water[prev] - water[next])
      const slope = Math.min(1, dy * 1.23)
      if (k) {
        const distance = Math.hypot(
          (x - (prev % n)) * step,
          (z - ((prev / n) | 0)) * step,
          water[prev] - water[i],
        )
        metres += distance
        s += distance / (1 + slope * 1.6)
      }
      if (water[prev] - water[i] > 0.26 && water[i] - water[next] < 0.24) {
        for (let d = 0; d < 9 && dropCount < drops.count; d++)
          drops.setXYZ(dropCount++, x * step - 50, water[i] + 0.07, z * step - 50)
      }
      const scale = step / Math.max(1, Math.hypot(dx, dz))
      for (let r = -3; r <= 3; r++)
        for (let c = -3; c <= 3; c++) {
          const j = i + r * n + c
          if (j < 0 || j >= count || x + c < 0 || x + c >= n || water[j] - world.h[j] > 0.145) continue
          const w = 1 / (1 + r * r + c * c)
          if (w <= weight[j]) continue
          weight[j] = w
          station[j] = Math.max(0, s + (c * dx + r * dz) * scale)
          fall[j] = slope
        }
    }
    return dropCount
  }
  const weight = new Float32Array(count)
  const position: number[] = [],
    attr: number[] = [],
    indices: number[] = []
  function vertex(i: number) {
    if (ids[i] >= 0) return ids[i]
    const id = (ids[i] = position.length / 3)
    const ground = world.h[i]
    const depth = water[i] < -10 ? -0.04 : water[i] - ground
    position.push((i % n) * step - 50, ground + depth, ((i / n) | 0) * step - 50)
    attr.push(station[i], depth, fall[i])
    return id
  }
  function rebuild(springs: Point[]) {
    banks.array.fill(0)
    banks.needsUpdate = true
    metres = 0
    mesh.visible = mist.visible = false
    if (!springs.length) return
    engine.hydroBegin()
    weight.fill(0)
    station.fill(-1)
    fall.fill(0)
    let numDrops = 0
    for (const spring of springs) numDrops = trace(spring, numDrops)
    for (let i = 0; i < count; i++) {
      if (water[i] < -10 || water[i] <= world.h[i]) continue
      const x = i % n
      for (let dz = -2; dz <= 2; dz++)
        for (let dx = -2; dx <= 2; dx++) {
          const j = i + dz * n + dx
          if (x + dx < 0 || x + dx >= n || j < 0 || j >= count) continue
          const weight = 255 - 46 * (dz * dz + dx * dx)
          if (weight > banks.array[j]) banks.array[j] = weight
        }
    }
    mistGeometry.setDrawRange(0, numDrops)
    mist.visible = numDrops > 0
    drops.needsUpdate = true
    ids.fill(-1)
    position.length = attr.length = indices.length = 0
    for (let z = 0; z < n - 1; z++)
      for (let x = 0; x < n - 1; x++) {
        const i = z * n + x
        if (water[i] < -10 && water[i + 1] < -10 && water[i + n] < -10 && water[i + n + 1] < -10) continue
        const a = vertex(i),
          b = vertex(i + n),
          c = vertex(i + 1),
          d = vertex(i + n + 1)
        indices.push(a, b, c, b, d, c)
      }
    if (!indices.length) return
    geometry.dispose()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    geometry.setAttribute('current', new THREE.Float32BufferAttribute(attr, 3))
    geometry.setIndex(indices)
    mesh.visible = true
  }

  function level(x: number, z: number) {
    if (!mesh.visible || Math.abs(x) >= 50 || Math.abs(z) >= 50) return -Infinity
    const a = (x + 50) / step,
      b = (z + 50) / step
    const i = Math.floor(b) * n + Math.floor(a)
    if (ids[i] < 0 || ids[i + 1] < 0 || ids[i + n] < 0 || ids[i + n + 1] < 0) return -Infinity
    const u = a % 1,
      v = b % 1
    const at = (k: number) => (water[k] < -10 ? world.h[k] - 0.04 : water[k])
    const height =
      u + v < 1
        ? at(i) * (1 - u - v) + u * at(i + 1) + v * at(i + n)
        : at(i + n + 1) * (u + v - 1) + (1 - u) * at(i + n) + (1 - v) * at(i + 1)
    return height > world.e.sample(x, z) ? height : -Infinity
  }
  return {
    rebuild,
    level,
    banks,
    update(seconds: number, seaLevel: number, dark: number) {
      time.value = seconds
      sea.value = seaLevel
      night.value = dark
    },
    erode() {
      if (mesh.visible) engine.hydroErode()
    },
    flowLength: () => metres,
  }
}
