import * as T from 'three/webgpu'
import {
  luminance,
  max,
  smoothstep,
  pass,
  abs,
  attribute,
  normalView,
  positionViewDirection,
  vec2,
  vec3,
  vec4,
  float,
  mix,
  texture,
  time,
  positionWorld,
  pow,
  uniform,
} from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { godrays } from 'three/addons/tsl/display/GodraysNode.js'
import type { Graphics } from './renderer'

const fields = ['ceramic', 'basalt', 'lagoon'] as const
type Field = (typeof fields)[number]
export class SurfaceLibrary {
  maps = {} as Record<Field, { normal: T.Texture; surface: T.Texture }>
  static async load() {
    const l = new SurfaceLibrary()
    const loader = new T.TextureLoader()
    await Promise.all(
      fields.map(async (field) => {
        const load = async (suffix: string) => {
          const tex = await loader.loadAsync(
            import.meta.env.BASE_URL + 'materials/' + field + '-' + suffix + '.png',
          )
          tex.wrapS = tex.wrapT = T.RepeatWrapping
          tex.anisotropy = 4
          return tex
        }
        const [normal, surface] = await Promise.all([load('normal'), load('surface')])
        l.maps[field] = { normal, surface }
      }),
    )
    return l
  }
  metal(map: T.Texture) {
    const { surface, normal } = this.maps.ceramic
    return new T.MeshStandardMaterial({
      map,
      roughness: 0.91,
      metalness: 0.24,
      aoMap: surface,
      aoMapIntensity: 1,
      normalMap: normal,
      normalScale: new T.Vector2(1.09, 1.09),
      roughnessMap: surface,
      metalnessMap: surface,
    })
  }
  basalt() {
    const { surface, normal } = this.maps.basalt
    return new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      aoMap: surface,
      normalMap: normal,
      normalScale: new T.Vector2(1.09, 1.09),
      roughnessMap: surface,
      side: T.DoubleSide,
    })
  }
}

function rim() {
  return pow(abs(normalView.dot(positionViewDirection)).saturate().oneMinus(), 3.25)
}
// Packed vertex colours identify cyan lamps on the original Bloodshot assemblies.
export function enamel() {
  const shell = new T.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.53, metalness: 0.084 })
  const color = attribute('color', 'vec3')
  const lamp = smoothstep(0.87, 0.99, color.b)
    .mul(smoothstep(0.65, 0.82, color.g))
    .mul(smoothstep(0.65, 0.87, color.r.oneMinus()))
  shell.emissiveNode = vec3(0.25, 0.55, 0.86)
    .mul(rim())
    .mul(0.21)
    .add(vec3(0.052, 1.19, 1.87).mul(lamp))
  return shell
}
export function translucent(kind: 'crystal' | 'leaves') {
  const gem = kind === 'crystal'
  const mat = new T.MeshSSSNodeMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: gem ? 0.29 : 0.79,
    metalness: 0.01,
  })
  mat.thicknessColorNode = gem ? vec3(1.0, 0.48, 0.061) : vec3(0.55, 0.86, 0.13)
  mat.thicknessPowerNode = float(gem ? 2.25 : 2.8)
  mat.thicknessAttenuationNode = float(gem ? 0.52 : 0.35)
  mat.thicknessDistortionNode = float(0.24)
  mat.thicknessAmbientNode = float(0.048)
  mat.thicknessScaleNode = float(gem ? 1.37 : 0.84)
  mat.emissiveNode = gem
    ? vec3(1.36, 0.643, 0.044).mul(rim().mul(1.2).add(0.37))
    : vec3(0.14, 0.23, 0.031).mul(rim()).mul(0.31)
  return mat
}

// The riverbed has two drifting cellular fields. A separate distorted planar
// reflection is projected onto the partially transparent water plane above it.
export function riverbed(maps: SurfaceLibrary, tint: T.Color) {
  const material = new T.MeshStandardNodeMaterial({ roughness: 0.9, color: tint })
  const water = maps.maps.lagoon
  const uv = positionWorld.xz
  const drift = time.mul(0.027)
  const offset = texture(water.normal, uv.mul(0.063).add(vec2(drift, drift.negate())))
    .rg.sub(0.5)
    .mul(0.19)
  const a = texture(water.surface, uv.mul(0.084).add(offset).add(drift))
  const b = texture(water.surface, uv.mul(0.119).sub(offset).add(vec2(drift.negate(), drift)))
  const ripple = a.r.mul(b.r).mul(1.3).add(a.r.mul(0.41)).add(b.r.mul(0.36))
  material.emissiveNode = vec3(0.34, 0.97, 0.87).mul(ripple).mul(0.97)
  material.colorNode = uniform(tint).mul(a.g.mul(0.58).add(0.75))
  return material
}

// Geometry and light passes stay linear HDR until RenderPipeline applies ACES.
export class Illumination {
  private pipeline?: T.RenderPipeline
  private passes: { dispose(): void }[] = []
  private quality?: Graphics
  constructor(
    private renderer: T.WebGPURenderer,
    private scene: T.Scene,
    private camera: T.PerspectiveCamera,
    private sun: T.DirectionalLight,
  ) {
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
  }
  clear() {
    this.pipeline?.dispose()
    this.pipeline = undefined
    this.passes.forEach((p) => p.dispose())
    this.passes = []
    this.quality = undefined
  }
  prepare(quality: Graphics) {
    this.clear()
    this.quality = quality
    if (quality === 'Low') return
    const gpu = 'isWebGPUBackend' in this.renderer.backend
    if (!gpu && quality === 'Balanced') return
    const r = this.renderer
    const high = quality === 'High'
    const scene = pass(this.scene, this.camera, { samples: gpu ? 4 : 0 })
    const color = scene.getTextureNode('output'),
      depth = scene.getTextureNode('depth')
    // Reconstruct surface normals from depth, avoiding an extra full G-buffer.
    const contact = ao(depth, null!, this.camera)
    contact.samples.value = high ? 16 : 8
    contact.resolutionScale = high ? 0.82 : 0.55
    contact.radius.value = 1.16
    contact.thickness.value = 1.03
    contact.scale.value = 1.38
    const ambient = mix(float(1), contact.getTextureNode().r, high ? 0.67 : 0.52)
    const glare = bloom(color, 0.24, 0.32, 1.02)
    glare.setResolutionScale(high ? 0.7 : 0.48)
    const mist = godrays(depth, this.camera, this.sun)
    mist.density.value = 0.23
    mist.distanceAttenuation.value = 1.13
    mist.maxDensity.value = 0.136
    mist.raymarchSteps.value = high ? 36 : 18
    mist.resolutionScale = high ? 0.5 : 0.34
    const scattered = mist.getTextureNode().r.mul(vec3(0.12, 0.145, 0.162))
    const direct = color.rgb.mul(ambient)
    const graded = mix(vec3(luminance(direct)), direct, 1.27)
    const frame = max(vec3(0), graded).add(glare.rgb).add(scattered)
    this.pipeline = new T.RenderPipeline(r, vec4(frame, 1))
    this.passes.push(scene, contact, glare, mist)
  }
  render(quality: Graphics) {
    if (this.quality !== quality) {
      // Shadow maps must exist before the volume pass can sample them.
      this.renderer.render(this.scene, this.camera)
      this.prepare(quality)
    }
    if (this.pipeline) this.pipeline.render()
    else this.renderer.render(this.scene, this.camera)
  }
}
