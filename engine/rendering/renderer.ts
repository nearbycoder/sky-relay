import * as T from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { Illumination } from './light'
import { AdaptiveResolution } from './resolution'
import { Library, disposeTree, vec, TAU, rect } from './art'
import { Sky } from './sky'
import { Landscape } from './terrain'
import { StreamingScene } from './streaming'
import { Pilot } from './pilot'
import { clamp, type Vec } from '../core'
import { sectors } from '../../worlds/climate'
import type { Session, Cue } from '../../game/session'

type Backend = WebGPURenderer
export type Graphics = 'Low' | 'Balanced' | 'High'
export type Engine = 'Auto' | 'WebGPU' | 'WebGL 2'
export interface VisualSettings {
  quality: Graphics
  adaptive: boolean
  backend: Engine
  fov: number
  distance: number
  motion: boolean
  trails: boolean
}
type Particle = {
  start: T.Vector3
  vel: T.Vector3
  color: T.Color
  birth: number
  life: number
  scale: number
}
class Sparks {
  mesh = new T.InstancedMesh(rect, new T.MeshBasicMaterial(), 380)
  pieces: Particle[] = []
  cursor = 0
  obj = new T.Object3D()
  constructor(root: T.Group) {
    root.add(this.mesh)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
  }
  burst(p: Vec, kind: Cue, t: number) {
    const n =
      kind === 'finish' || kind === 'best' || kind === 'ascend'
        ? 110
        : kind === 'pickup'
          ? 24
          : kind === 'land'
            ? 7
            : 13
    const size = n === 110 ? 3.4 : 1
    const palette =
      kind === 'pickup' || n > 99 ? [0xffb91d, 0xff7d11, 0xfff9c5, 0xffe744] : [0xffffff, 0x47fdff, 0x59c7ff]
    for (let j = 0; j < n; j++) {
      const theta = Math.random() * TAU,
        r = (1 + Math.random() * 2.6) * size
      const q = this.pieces[this.cursor] ?? {
        start: new T.Vector3(),
        vel: new T.Vector3(),
        color: new T.Color(),
        life: 0,
        birth: 0,
        scale: 0,
      }
      q.start.fromArray(p)
      q.start.y += 0.1
      q.vel.set(Math.cos(theta) * r, (Math.random() * 3.64 + 1) * size, Math.sin(theta) * r)
      q.color.setHex(palette[j % palette.length])
      q.life = Math.random() * 0.24 + 0.36 + (size - 1) * 0.43
      q.birth = t
      q.scale = 0.045 + Math.random() * 0.086
      this.pieces[this.cursor] = q
      this.cursor = (this.cursor + 1) % 380
    }
  }
  tick(t: number) {
    let n = 0
    for (const q of this.pieces) {
      const u = t - q.birth
      if (u < 0 || u > q.life) continue
      const size = q.scale * (1 - u / q.life)
      const obj = this.obj
      obj.position.copy(q.start).addScaledVector(q.vel, u)
      obj.position.y -= 5.5 * u * u
      obj.rotation.set(u * 6, q.birth, u * 8)
      obj.scale.set(size * 0.84, size * 1.85, size * 0.65)
      obj.updateMatrix()
      this.mesh.setMatrixAt(n, obj.matrix)
      this.mesh.setColorAt(n++, q.color)
    }
    if (n > 0) {
      this.mesh.instanceMatrix.needsUpdate = true
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
    }
    this.mesh.count = n
  }
}
export class Viewport {
  lights: Illumination
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(57, 1, 0.08, 315)
  light = new T.DirectionalLight(0xfff6db, 2.34)
  ambient = new T.HemisphereLight(0xfffafa, 0x7d9bda, 1.46)
  sun = new T.Vector3(-16, 27, 9)
  yaw = 0
  pitch = 0.232
  radius = 7.21
  t = 0
  fps = 60
  lastSecond = 0
  fpsCount = 0
  stage = new T.Group()
  pilot!: Pilot
  sky!: Sky
  land!: Landscape
  fx!: Sparks
  focus = new T.Vector3()
  trackY = 0
  network = false
  freeCamera = false
  backend = 'WebGL 2'
  world!: StreamingScene
  private scenery = new T.Group()
  private origin = new T.Vector3()
  private lastOrigin = new T.Vector3()
  private environment = -1
  private tintRemaining = 0
  private tintTarget = new T.Color()
  private stageRevision = -1
  private resolution = new AdaptiveResolution()
  private quality = ''
  private reset = true
  private fallTilt = 0
  private boom = 0
  private ray = new T.Ray()
  private blocker = new T.Box3()
  private hit = new T.Vector3()
  private chest = new T.Vector3()
  private constructor(
    public canvas: HTMLCanvasElement,
    public render: Backend,
    public lib: Library,
    public options: VisualSettings,
  ) {
    this.scene.add(this.light, this.light.target, this.ambient)
    this.light.shadow.radius = 2.48
    this.light.shadow.blurSamples = 12
    this.lights = new Illumination(render, this.scene, this.camera, this.light)
    this.light.shadow.normalBias = 0.024
    this.light.shadow.bias = -0.0004
    const sh = this.light.shadow.camera
    sh.near = 0.5
    sh.far = 78
    sh.left = sh.bottom = -21
    sh.right = sh.top = 21
    this.render.shadowMap.type = T.PCFShadowMap
    this.resize()
  }
  static async create(canvas: HTMLCanvasElement, options: VisualSettings, onstage: (s: string) => void) {
    const assets = Library.load()
    const out = new WebGPURenderer({
      canvas,
      antialias: options.quality !== 'Low',
      alpha: false,
      forceWebGL: options.backend === 'WebGL 2' || !navigator.gpu || !window.isSecureContext,
      powerPreference: 'high-performance',
    })
    await out.init()
    onstage('Assembling the wind farm')
    const viewport = new Viewport(canvas, out, await assets, options)
    viewport.backend = 'isWebGPUBackend' in out.backend ? 'WebGPU' : 'WebGL 2'
    return viewport
  }
  get resolutionScale() {
    return this.resolution.scale
  }
  adapt(dt: number) {
    if (this.options.adaptive && this.resolution.sample(dt)) this.render.setPixelRatio(this.resolution.ratio)
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight
    const quality = this.options.quality
    this.resolution.reset(
      Math.min(window.devicePixelRatio, quality === 'High' ? 2 : quality === 'Low' ? 0.83 : 1.35),
    )
    this.render.setDrawingBufferSize(w, h, this.resolution.ratio)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.render.shadowMap.enabled = quality !== 'Low'
    this.light.castShadow = quality !== 'Low'
    const resolution = quality === 'High' ? 2048 : 1024
    if (this.light.shadow.mapSize.x !== resolution) {
      this.light.shadow.mapSize.set(resolution, resolution)
      if (this.light.shadow.map) {
        this.light.shadow.map.setSize(resolution, resolution)
      }
      this.lights.clear()
    }
  }
  load(g: Session) {
    const r = g.route,
      cl = sectors[r.sector]
    this.stageRevision = g.stageRevision
    this.quality = this.options.quality
    this.resize()
    this.land?.dispose()
    disposeTree(this.stage, this.lib)
    this.stage = new T.Group()
    this.scene.add(this.stage)
    this.sky = new Sky(this.stage, cl, 714 + r.sector)
    this.pilot = new Pilot(this.stage, this.lib)
    this.world = new StreamingScene(this.stage, this.lib)
    this.fx = new Sparks(this.stage)
    this.lastOrigin.fromArray(g.stream.shift)
    this.origin.copy(this.lastOrigin)
    this.landscape(g)
    this.tintRemaining = 0
    this.tint(1)
    this.resetCamera()
  }
  private tint(alpha: number) {
    const cl = sectors[this.environment],
      target = this.tintTarget
    this.sky.tint(cl, alpha)
    // Changing a fog node invalidates material programs for the entire world.
    // Keep its identity while crossing a border, and change only the uniforms.
    target.setHex(cl.fog)
    if (this.scene.background instanceof T.Color) this.scene.background.lerp(target, alpha)
    else this.scene.background = new T.Color(cl.fog)
    if (this.scene.fog) this.scene.fog.color.lerp(target, alpha)
    else this.scene.fog = new T.FogExp2(cl.fog, 0.0094)
    this.light.color.lerp(target.setHex(cl.light), alpha)
    this.ambient.color.lerp(target.setHex(cl.floor), alpha)
    const night = [3, 5, 6, 7].includes(this.environment)
    this.light.intensity += ((night ? 1.52 : 2.34) - this.light.intensity) * alpha
    this.ambient.intensity += ((night ? 1.08 : 1.46) - this.ambient.intensity) * alpha
    this.ambient.groundColor.lerp(target.setHex(night ? 0x4b3e83 : 0x7d9bda), alpha)
  }
  private landscape(g: Session, previous?: Landscape) {
    const r = g.route,
      cl = sectors[r.sector]
    if (this.environment !== r.sector) this.tintRemaining = 0.9
    this.environment = r.sector
    this.scenery = new T.Group()
    this.stage.add(this.scenery)
    this.origin.fromArray(g.stream.shift)
    const neighbours = g.stream.spans
      .filter((a) => a.id !== r.id)
      .flatMap((a) => a.r.blocks.map((b) => ({ ...b, at: b.at.map((v, i) => v + a.offset[i]) as Vec })))
    this.land = new Landscape(
      this.scenery,
      this.lib,
      { ...r, blocks: [...r.blocks, ...neighbours] },
      cl,
      this.quality === 'High' ? 1.25 : this.quality === 'Low' ? 0.45 : 0.91,
      r.id + g.state.variant * 61,
      previous,
    )
  }
  private syncWorld(g: Session) {
    const current = vec(...g.stream.shift)
    const delta = this.lastOrigin.clone().sub(current)
    if (delta.lengthSq() > 0) {
      this.focus.add(delta)
      this.trackY += delta.y
      this.camera.position.add(delta)
      this.lastOrigin.copy(current)
      for (const p of this.fx.pieces) p.start.add(delta)
    }
    this.scenery.position.copy(this.origin).sub(current)
    if (g.route.sector !== this.environment || Math.abs(this.scenery.position.z) > 125) {
      // Reserve the actual landing frame for the player, the new route
      // and the HUD. Keep the previous scenery in world space until the
      // next frame, when the incoming horizon can take over.
      if (delta.lengthSq() > 0) return
      const old = this.scenery,
        prior = this.land
      this.landscape(g, prior)
      prior.dispose()
      disposeTree(old, this.lib)
    }
  }
  resetCamera() {
    this.yaw = 0
    this.pitch = 0.232
    this.radius = this.options.distance
    this.reset = true
    this.pilot?.reset()
  }
  project(point: Vec, offset: number = 0) {
    const v = vec(...point)
    v.y += offset
    v.project(this.camera)
    return {
      x: (v.x + 1) * 0.5 * this.canvas.clientWidth,
      y: (1 - v.y) * 0.5 * this.canvas.clientHeight,
      visible: v.z < 1 && v.z > -1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1,
    }
  }
  // Prevent a high platform behind the pilot from filling the camera. The
  // camera retracts immediately, then eases back to its requested distance.
  private clearance(g: Session, eye: T.Vector3, requested: number) {
    const ray = this.ray
    ray.origin.copy(this.focus)
    ray.direction.copy(eye).sub(this.focus).normalize()
    const tiles = g.core.tiles
    let available = requested
    for (let i = 0; i < g.stream.count * 12; i += 12) {
      if (!tiles[i + 11]) continue
      const x = tiles[i],
        y = tiles[i + 1],
        z = tiles[i + 2]
      if (y < Math.min(eye.y, ray.origin.y) - 0.25 || y > Math.max(eye.y, ray.origin.y) + 8) continue
      const w = tiles[i + 3] + 0.22,
        d = tiles[i + 4] + 0.22
      if (Math.abs(x - ray.origin.x) > requested + w || Math.abs(z - ray.origin.z) > requested + d) continue
      this.blocker.min.set(x - w, y - (tiles[i + 8] === 5 ? 7.5 : 1.18), z - d)
      this.blocker.max.set(x + w, y + 0.24, z + d)
      if (!this.blocker.containsPoint(ray.origin) && ray.intersectBox(this.blocker, this.hit)) {
        available = Math.min(available, Math.max(4.8, ray.origin.distanceTo(this.hit) - 0.19))
      }
    }
    return available
  }
  private follow(g: Session, dt: number, pos: Vec) {
    const p = g.p
    const [x, y, z] = pos
    const aimY = p[6] ? y : clamp(y, this.trackY - 3.8, this.trackY + 3.8)
    const mix = this.reset ? 1 : 1 - Math.exp(-dt * (p[6] ? 14 : 6))
    this.trackY = this.reset ? y : this.trackY + (aimY - this.trackY) * mix
    const camera = this.camera
    const focus = vec(x, this.trackY + 2.045, z)
    const fwd = vec(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
    const lift = clamp((y - this.trackY) * 0.27, -0.7, 0.53)
    focus.y += lift
    focus.addScaledVector(fwd, 1.93)
    const close = this.reset ? 1 : 1 - Math.exp(-dt * 22)
    this.focus.lerp(focus, close)
    const r = this.radius + (this.camera.aspect < 0.98 ? 1.17 : 0) + 1.3
    const targetTilt = this.options.motion ? clamp((-p[4] - 2) / 10, 0, 1) * 0.065 : 0
    this.fallTilt += (targetTilt - this.fallTilt) * (this.reset ? 1 : 1 - Math.exp(-dt * 8.5))
    const pitch = this.pitch + this.fallTilt
    const eye = this.focus.clone().addScaledVector(fwd, -r * Math.cos(pitch))
    eye.y += Math.sin(pitch) * r
    const available = this.clearance(g, eye, r)
    this.boom = this.reset
      ? available
      : Math.min(available, this.boom + (available - this.boom) * (1 - Math.exp(-dt * 10)))
    camera.position.copy(this.focus).lerp(eye, this.boom / r)
    const proposed = this.options.fov + (this.options.motion ? Math.min(7, Math.max(0, p[27] - 8) * 0.46) : 0)
    camera.fov += (proposed - camera.fov) * (this.reset ? 1 : 1 - Math.exp(-dt * 7))
    camera.updateProjectionMatrix()
    camera.lookAt(this.focus)
    this.reset = false
  }
  frame(g: Session, dt: number, paused = false, alpha = 1) {
    if (this.stageRevision !== g.stageRevision || this.quality !== this.options.quality) this.load(g)
    this.syncWorld(g)
    const p = g.p
    if (!paused) this.t += dt
    const t = this.t,
      pos = g.renderPosition(alpha)
    if (!this.freeCamera) this.follow(g, dt, pos)
    if (this.world.inspection) {
      this.pilot.group.visible = this.pilot.shadow.visible = false
    } else this.pilot.update(p, t, paused ? 0 : dt, pos)
    this.light.target.position.set(pos[0], pos[1], pos[2] - 6)
    this.light.position.copy(this.light.target.position).add(this.sun)
    if (this.tintRemaining > 0) {
      this.tint(Math.min(1, dt / this.tintRemaining))
      this.tintRemaining -= dt
    }
    this.sky.tick(this.camera)
    this.land.tick(t, paused ? 0 : dt, !!g.line)
    this.chest.set(pos[0], pos[1] + 1.12, pos[2])
    this.lib.sight.aim(this.camera, this.chest)
    this.world.tick(g, t, paused ? 0 : dt, this.camera, this.network || this.options.trails, this.freeCamera)
    this.lib.sight.resolve(this.stage, this.camera, this.chest, this.freeCamera && !this.world.inspection)
    this.fx.tick(t)
    this.lights.render(this.options.quality)
    this.lastSecond += dt
    this.fpsCount++
    if (this.lastSecond > 0.67) {
      this.fps = this.fpsCount / this.lastSecond
      this.fpsCount = 0
      this.lastSecond = 0
    }
  }
}
