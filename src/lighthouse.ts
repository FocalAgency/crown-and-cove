import * as THREE from 'three'
import { model, surface } from './coastalModel'

export function lighthouse() {
  const { add, finish } = model()
  const ivory = 0xf4e7cf,
    oxide = 0xb54129,
    iron = 0x253337,
    granite = 0x908878,
    slate = 0x445461,
    green = 0x244c41,
    brass = 0xb98344,
    trim = 0xe2d4b8
  const tau = Math.PI * 2
  function drum(
    bottom: number,
    top: number,
    radius: number,
    upper: number,
    paint: number,
    type = surface.trim,
    segments = 48,
  ) {
    add(
      new THREE.CylinderGeometry(upper, radius, top - bottom, segments).translate(0, (top + bottom) / 2, 0),
      paint,
      type,
    )
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: number,
    pitch = 0,
    yaw = 0,
    type = surface.trim,
  ) {
    add(new THREE.BoxGeometry(w, h, d).rotateX(pitch).translate(x, y, z).rotateY(yaw), paint, type)
  }
  function ring(y: number, r: number, section: number, paint: number) {
    add(new THREE.TorusGeometry(r, section, 6, 48).rotateX(Math.PI / 2).translate(0, y, 0), paint)
  }
  // A battered granite plinth and limewashed walls, with a corbelled gallery.
  drum(-0.95, 0.14, 1.07, 1.02, granite, surface.tower)
  drum(0.14, 0.22, 1.04, 1.04, 0x706a60)
  drum(0.22, 0.36, 0.87, 0.82, granite, surface.tower)
  drum(0.36, 3.53, 0.78, 0.53, ivory, surface.tower)
  drum(3.53, 3.6, 0.56, 0.59, granite)
  drum(3.6, 3.76, 0.59, 0.8, trim)
  drum(3.76, 3.84, 0.84, 0.84, iron)
  for (let i = 0; i < 12; i++) box(0, 3.63, 0.611, 0.064, 0.32, 0.13, granite, 0.51, (i * tau) / 12)
  // Lens at 4.35 aligns with the moving light in sky.ts.
  drum(3.84, 4.06, 0.53, 0.53, 0x334041)
  ring(4.035, 0.534, 0.026, brass)
  drum(4.06, 4.64, 0.464, 0.464, 0xffcf72, surface.glass, 16)
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16
    box(0, 4.036, 0.792, 0.024, 0.414, 0.024, iron, 0, a)
    box(0, 4.35, 0.478, 0.028, 0.61, 0.042, iron, 0, a)
  }
  ring(4.34, 0.473, 0.012, brass)
  ring(4.04, 0.792, 0.012, iron)
  ring(4.23, 0.792, 0.02, iron)
  drum(4.64, 4.72, 0.56, 0.62, iron)
  drum(4.72, 4.8, 0.66, 0.66, oxide)
  drum(4.8, 5.07, 0.66, 0.344, oxide)
  drum(5.07, 5.16, 0.344, 0.148, oxide)
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16
    box(0, 4.935, 0.503, 0.023, 0.418, 0.021, 0x8d3425, -0.86, a)
    box(0, 5.115, 0.247, 0.023, 0.217, 0.02, 0x8d3425, -1.14, a)
  }
  drum(5.16, 5.26, 0.152, 0.09, iron)
  add(new THREE.SphereGeometry(0.082, 12, 8).translate(0, 5.3, 0), brass)
  drum(5.32, 5.57, 0.022, 0.01, iron, 0, 8)

  function sash(x: number, y: number, z: number, a: number) {
    box(x, y, z, 0.267, 0.403, 0.092, granite, 0, a)
    box(x, y, z + 0.054, 0.204, 0.324, 0.036, iron, 0, a)
    box(x, y, z + 0.073, 0.164, 0.267, 0.015, 0x53808c, 0, a)
    box(x, y, z + 0.086, 0.014, 0.284, 0.01, trim, 0, a)
    box(x, y, z + 0.086, 0.177, 0.016, 0.011, trim, 0, a)
    box(x, y - 0.194, z + 0.036, 0.302, 0.048, 0.148, trim, 0, a)
    box(x, y + 0.194, z + 0.021, 0.284, 0.042, 0.111, trim, 0, a)
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * tau) / 4
    sash(0, 1.906, 0.654, a)
    sash(0, 2.954, 0.572, a + tau / 8)
  }
  // Door, dressed lintel, brass knob and three stone steps.
  box(0, 0.672, 0.746, 0.442, 0.895, 0.125, granite)
  box(0, 0.655, 0.816, 0.329, 0.84, 0.048, green)
  for (let i = -2; i <= 2; i++) box(0.061 * i, 0.662, 0.843, 0.055, 0.777, 0.009, 0x30594c)
  add(new THREE.SphereGeometry(0.018, 8, 6).translate(0.108, 0.585, 0.86), brass)
  box(0, 1.127, 0.776, 0.507, 0.095, 0.189, trim)
  for (let i = 0; i < 3; i++)
    box(0, 0.047 - i * 0.071, 0.99 + i * 0.205, 0.613 + i * 0.1, 0.332, 0.208, granite)

  // Keeper's house. Triangular gables meet individually lapped slate courses.
  box(-1.423, -0.377, 0, 1.64, 1.181, 1.157, granite, 0, 0, surface.wall)
  box(-1.423, 0.658, 0, 1.59, 0.9, 1.114, 0xddd1b6, 0, 0, surface.wall)
  const peak = 1.469,
    slope = 0.648
  const gable = new THREE.Shape()
  gable.moveTo(-0.557, 0)
  gable.lineTo(0.557, 0)
  gable.lineTo(0, 0.557 * slope)
  gable.closePath()
  add(
    new THREE.ExtrudeGeometry(gable, { depth: 1.59, bevelEnabled: false })
      .rotateY(Math.PI / 2)
      .translate(-2.218, 1.108, 0),
    0xddd1b6,
    surface.wall,
  )
  for (const side of [-1, 1]) {
    const a = side < 0 ? Math.PI : 0
    for (const x of [-1.936, -1.315]) sash(side * x, 0.678, 0.549, a)
    box(-1.433, 1.049, side * 0.637, 1.712, 0.092, 0.06, iron)
    for (let row = 0; row < 7; row++) {
      const z = 0.607 - row * 0.095
      box(
        -1.435,
        peak - slope * z,
        side * z,
        1.736,
        0.053,
        0.135,
        row % 2 ? slate : 0x4e5d66,
        side * 0.64,
        0,
        surface.slate,
      )
    }
  }
  box(-1.434, peak + 0.014, 0, 1.744, 0.076, 0.081, 0x394248)
  sash(0, 0.718, 2.211, -tau / 4)
  box(-1.982, 1.486, -0.178, 0.248, 0.662, 0.235, 0x985f45, 0, 0, surface.wall)
  box(-1.982, 1.801, -0.178, 0.305, 0.075, 0.291, granite)
  for (const x of [-2.048, -1.916]) {
    add(new THREE.CylinderGeometry(0.046, 0.054, 0.164, 12).translate(x, 1.914, -0.178), 0xa65738)
    add(new THREE.CylinderGeometry(0.057, 0.057, 0.039, 12).translate(x, 1.986, -0.178), 0x7d432f)
    add(new THREE.CircleGeometry(0.037, 12).rotateX(-Math.PI / 2).translate(x, 2.007, -0.178), iron)
  }
  return finish()
}
