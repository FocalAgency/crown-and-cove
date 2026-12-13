import * as THREE from 'three'
import { createLongship } from './longship'
import { createCrew } from './norse'
import type { World } from './world'

const { cos, sin, PI } = Math
const { smoothstep, clamp, lerp } = THREE.MathUtils

// Locate a real beach on this heightfield, favouring broad shoals facing the
// open sea. All shots and actor paths use this local shoreline coordinate system.
function anchorage({ e, trees }: World) {
  const shore = (x: number) => {
    for (let z = 48; z >= -42; z -= 0.25) {
      if (e.sample(x, z) > 0) return z + 0.12
    }
    return -Infinity
  }
  let best = Infinity,
    center = 0
  for (let x = -35; x <= 35; x += 0.5) {
    const z = shore(x)
    if (!Number.isFinite(z)) continue
    let cost = Math.abs(x + 16) * 0.038
    for (const off of [0, -7, 7]) {
      const u = x + off,
        at = shore(u)
      cost += Math.abs(z - at) * 0.37
      if (!Number.isFinite(at)) break
      for (const s of [-1, 0, 1]) {
        cost += Math.abs(at - shore(u + s)) * 0.6
        for (let d = 1; d <= 6; d++) {
          const y = e.sample(u + s, at - d)
          const i = Math.round((u + s + 50) * 3.2) + 321 * Math.round((at - d + 50) * 3.2)
          cost +=
            (Math.abs(y - d * 0.34) + Number(!!trees[i]) * 4 + (y < 0 ? 6 : 0)) * (off === 0 ? 0.37 : 0.11)
        }
      }
    }
    if (cost < best) {
      best = cost
      center = x
    }
  }
  if (!Number.isFinite(best)) return null
  return [0, -7, 7].map((dx) => ({ x: center + dx, z: shore(center + dx) }))
}

// Foam trails narrow towards the moving bow and disperse in the wake.
function wake() {
  const strength = { value: 1 },
    time = { value: 0 }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 11).rotateX(-PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { strength, time },
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 p; void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 p;uniform float time,strength;
    void main(){
      float s=p.y+5.5;
      float width=.24+.19*s+.15*sin(s*2.-time*3.);
      float trail=abs(abs(p.x)-width);
      float bubbles=fract(sin(dot(floor(p*13.+vec2(0.,-time*17.)),vec2(12.989,78.23)))*43758.);
      float a=(1.-smoothstep(.0,.26+s*.042,trail))*(1.-smoothstep(3.,11.,s));
      gl_FragColor=vec4(.83,1.,.96,a*strength*(.2+.6*bubbles));
    }`,
    }),
  )
  return { mesh, strength, time }
}
export function makeFleet(world: World) {
  const group = new THREE.Group()
  const lens = new THREE.PerspectiveCamera(39, 1, 0.07, 1200)
  const crew = createCrew()
  group.add(crew.group)
  const rings = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.87, 1, 36).rotateX(-PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xe1fffa, transparent: true, opacity: 0.58, depthWrite: false }),
    12,
  )
  rings.frustumCulled = false
  group.add(rings)
  const splash = new THREE.Matrix4()
  const ships = Array.from({ length: 3 }, () => {
    const boat = createLongship(),
      foam = wake()
    group.add(boat.group, foam.mesh)
    return { boat, foam }
  })
  let beaches: ReturnType<typeof anchorage>
  function scout() {
    beaches = anchorage(world)
    return !!beaches
  }
  function frame(t: number, still: boolean) {
    if (!beaches) return
    const poses = []
    rings.count = 0
    for (const [i, { boat, foam }] of ships.entries()) {
      const { x, z } = beaches[i]
      const arrival = 15 + i * 1.25
      const distance = Math.max(0, arrival - t)
      const glide = Math.min(1, distance / 3)
      const advance = 1.74 * (distance < 3 ? (distance * distance) / 6 : distance - 1.5)
      const hull = boat.group
      const wave = still ? 0 : sin(t * 2.06 + i * 4)
      hull.position.set(x, 0.05 + wave * 0.052 * glide, z + 2.79 + advance)
      hull.rotation.set(0.014 * wave, PI, 0.035 * sin(t * 1.6 + i) * glide, 'YXZ')
      boat.update(t + i, smoothstep(t, arrival - 4, arrival))
      foam.mesh.position.set(x, 0.035, hull.position.z + 2.51)
      foam.strength.value = glide
      foam.time.value = t
      for (let j = 0; j < 4; j++) {
        const elapsed = t - arrival - 0.82 * j
        if (elapsed < 0) continue
        const side = j % 2 === 0 ? -1 : 1
        const step = smoothstep(elapsed, 0, 0.75)
        const walk = clamp((elapsed - 0.5) * 0.84, 0, 6.4 - j * 0.65)
        const u = x + side * (0.33 + step * 0.48 + walk * (j < 2 ? 0.22 : 0.058))
        const v = z + 1.15 - walk
        const ground = world.e.sample(u, v)
        const y = lerp(0.52, Math.max(-0.31, ground), step) + 0.26 * sin(PI * step)
        if (ground < 0 && elapsed > 0.54) {
          const r = 0.13 + 0.44 * ((elapsed - 0.54) % 1)
          splash.makeScale(r, 1, r * 0.82).setPosition(u, 0.021, v + 0.1)
          rings.setMatrixAt(rings.count++, splash)
        }
        poses.push({
          x: u,
          y,
          z: v,
          yaw: PI - side * 0.21,
          pace: 1 - smoothstep(walk, 6 - j * 0.65, 6.4 - j * 0.65),
        })
      }
    }
    rings.instanceMatrix.needsUpdate = true
    crew.update(poses, t)
    const bow = ships[0].boat.group.position
    const { x, z } = beaches[0]
    const aim = (cx: number, cy: number, cz: number, y: number, focusZ: number, fov: number, focusX = 0) => {
      lens.position.set(x + cx, cy, cz)
      lens.lookAt(x + focusX, y, focusZ)
      lens.aspect = innerWidth / innerHeight
      lens.fov = fov
      lens.updateProjectionMatrix()
    }
    // Four composed shots. Reduced-motion playback uses locked tripods.
    const move = still ? 0.55 : smoothstep(t, 0, 7)
    if (t < 7) {
      aim(11 - move * 5, 4.9 - move * 1.9, bow.z - 11, 1.88, bow.z, 43, -0.65)
    } else if (t < 13.6) {
      const u = still ? 0.55 : smoothstep(t, 7, 13.6)
      aim(-11 + u * 6, 10 - u * 4.6, bow.z + 14, 1.23, bow.z - 1.5, 43)
    } else if (t < 19.8) {
      const u = still ? 0.55 : smoothstep(t, 13.6, 19.8)
      aim(4.8 - u * 2, 4.2 - u * 1.7, z - 3.35, 1.31, z + 1.2, 49)
    } else {
      const u = still ? 0.5 : smoothstep(t, 19.8, 28)
      aim(-6 - u * 6, 8.1 + u * 5, z + 10 + u * 6, 1, z - 1.15, 42)
    }
  }
  return { group, lens, scout, frame }
}
