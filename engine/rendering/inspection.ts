import * as T from 'three'
import { clamp, type Core } from '../core'
import type { Viewport } from './renderer'
import { courierPose, densityFor, type Itinerary, type Selection } from './courier'
import { Session } from '../../game/session'
import { allowed, performanceFor } from '../../game/automation/network'

// A second simulation memory region keeps the live player's colliders,
// jump buffers, camera and path intact while displaying a remote district.
export class Inspection {
  private privateCore?: Core
  private saved?: [number, number, number]
  private target = new T.Object3D()
  private centre = new T.Vector3()
  private pivot = new T.Vector3()
  private position = new T.Vector3()
  private aim = new T.Vector3()
  private yaw = -0.65
  private pitch = 0.41
  private radius = 6
  private snap = true
  private density = 0
  private span = 0
  private total = 0
  private image?: Session
  selection: Selection = { id: 0, type: 0, index: 0, solo: false }
  info!: Itinerary & ReturnType<typeof performanceFor>
  wide = false
  get active() {
    return !!this.image
  }
  constructor(
    private pilot: Session,
    private view: Viewport,
  ) {}
  models(id: number) {
    const s = this.pilot.state,
      l = s.lines[id]
    return l?.active ? l.fleet.flatMap((n, i) => (n && allowed(s, l, i) ? [i] : [])) : []
  }
  get routes() {
    return Object.keys(this.pilot.state.lines)
      .map(Number)
      .filter((id) => this.models(id).length)
  }
  open(id: number, model = -1) {
    const models = this.models(id)
    if (!models.length) return false
    const s = this.pilot.state,
      v = this.view
    const type = models.includes(model) ? model : models[0]
    if (!this.active) {
      this.saved = [v.yaw, v.pitch, v.radius]
      this.wide = !v.options.motion
      this.selection.solo = false
      this.reset()
    }
    if (!this.image || id !== this.selection.id) {
      this.privateCore ??= this.pilot.core.fork()
      // Only the route and visual clock move. The main game owns all earnings.
      const g = (this.image = new Session(this.privateCore, {
        ...s,
        route: id,
        opened: [...s.opened],
        medals: [...s.medals],
      }))
      g.time = this.pilot.time
      this.density = densityFor(g.line)
      const bounds = new T.Box3()
      for (let i = 0; i < g.line.best.path.length; i += 5) {
        const p = g.line.best.path
        bounds.expandByPoint(this.position.set(p[i + 1], p[i + 2] + 1, p[i + 3]))
      }
      bounds.getCenter(this.centre)
      this.span = bounds.getSize(this.position).length()
      v.load(g)
      v.world.inspection = this.selection
      v.network = true
      v.freeCamera = true
      this.snap = true
    }
    this.selection.id = id
    this.selection.type = type
    this.selection.index = 0
    this.total = s.lines[id].fleet[type]
    this.info = { type, ...performanceFor(this.privateCore!, s, id, s.lines[id], type) }
    this.snap = true
    return true
  }
  close() {
    if (!this.image) return
    const v = this.view
    this.image = undefined
    v.freeCamera = false
    v.network = false
    v.load(this.pilot)
    ;[v.yaw, v.pitch, v.radius] = this.saved!
    v.frame(this.pilot, 0, true)
  }
  change(index: number) {
    this.selection.index = ((index % this.total) + this.total) % this.total
    this.snap = true
  }
  overview() {
    this.wide = !this.wide
    this.reset()
  }
  reset() {
    this.pitch = this.wide ? 0.71 : 0.41
    this.yaw = this.wide ? -1.05 : -0.65
    this.radius = 6
  }
  orbit(dx: number, dy: number) {
    this.yaw -= dx * 0.007
    this.pitch = clamp(this.pitch + dy * 0.006, -0.065, 1.44)
  }
  scale(delta: number) {
    this.radius = clamp(this.radius * Math.exp(delta * 0.0013), 2.6, 15)
  }
  tick(dt: number) {
    const v = this.view,
      g = this.image!,
      cam = v.camera
    const t = v.t + dt
    const phase = courierPose(
      g.core,
      this.info,
      this.selection.index,
      this.total,
      this.density,
      t,
      this.target,
    )
    const point = this.target.position
    g.p[0] = point.x
    g.p[1] = point.y - 1.05
    g.p[2] = point.z
    g.time += dt
    g.stream.tick(g.time, false)
    const aspect = Math.min(1, cam.aspect)
    const reach = Math.tan((v.options.fov * Math.PI) / 360)
    const ideal = (this.span * 0.53) / (Math.max(0.45, aspect) * reach)
    const radius = this.wide ? (clamp(ideal, 15, 29) * this.radius) / 6 : this.radius / Math.max(0.72, aspect)
    // Keep long routes inside the local scenery and fog volumes. Frame a
    // moving stretch of the route when the whole recording cannot fit.
    const goal = this.aim.copy(point)
    if (this.wide)
      goal
        .copy(this.centre)
        .sub(point)
        .clampLength(0, radius * reach * aspect * 0.58)
        .add(point)
    if (this.snap) this.pivot.copy(goal)
    const separation = this.pivot.distanceTo(goal)
    const mix = 1 - Math.exp(-dt * (this.wide ? 6 : 17))
    const lag = radius * reach * aspect * (this.wide ? 0.17 : 0.38)
    this.pivot.lerp(goal, Math.max(mix, 1 - lag / Math.max(lag, separation)))
    const r = Math.cos(this.pitch)
    this.position
      .set(r * Math.sin(this.yaw), Math.sin(this.pitch), r * Math.cos(this.yaw))
      .multiplyScalar(radius)
      .add(this.pivot)
    cam.position.copy(this.position)
    cam.fov = v.options.fov
    cam.updateProjectionMatrix()
    cam.lookAt(this.pivot)
    this.snap = false
    v.frame(g, dt)
    const at = v.project([point.x, point.y, point.z], this.wide ? 0.75 : 1.04)
    return { at, phase }
  }
}
