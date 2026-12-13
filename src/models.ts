import { Mesh, type BufferGeometry } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import castURL from './cast.glb?url'
import library from './island.glb?url'

const names = ['pine', 'oak', 'rock', 'lighthouse', 'cottage', 'mill', 'sails', 'lugger'] as const
export const roles = [
  'fisher',
  'baker',
  'farmer',
  'merchant',
  'king',
  'guard',
  'buck',
  'doe',
  'fawn',
] as const
export type Role = (typeof roles)[number]
export class ModelLoadError extends Error {}
export type Models = Record<Role | 'mackerel' | (typeof names)[number], BufferGeometry>

// Blender exports a single indexed primitive per asset. Discard the staging
// scene and share those buffers across the editor, previews and animation.
export async function loadModels(): Promise<Models> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [coast, cast] = await Promise.all([loader.loadAsync(library), loader.loadAsync(castURL)]).catch(
    (cause: unknown) => {
      throw new ModelLoadError('Island model download or decoding failed', { cause })
    },
  )
  const models = {} as Models
  for (const name of [...names, ...roles, 'mackerel'] as const) {
    const figure = !names.some((n) => n === name)
    const mesh = (figure ? cast : coast).scene.getObjectByName(name)
    if (!(mesh instanceof Mesh) || !mesh.geometry.hasAttribute('_kind'))
      throw new ModelLoadError('Incomplete island model: ' + name)
    const g: BufferGeometry = mesh.geometry
    const surface = figure
      ? 'joint'
      : name === 'cottage' || name === 'mill' || name === 'sails'
        ? 'surfaceID'
        : 'surfaceKind'
    g.setAttribute(surface, g.getAttribute('_kind'))
    g.deleteAttribute('_kind')
    models[name] = g
  }
  return models
}
