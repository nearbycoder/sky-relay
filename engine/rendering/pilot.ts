import * as T from 'three'
import { Library, radial, billboard, unitPanel, shape, vec } from './art'
import { clamp, type View, type Vec } from '../core'
import type { Span } from '../../worlds/stream'
import type { Session } from '../../game/session'
import { couriers, performanceFor, allowed } from '../../game/automation/network'
import { courierPose, densityFor, type Itinerary, type Selection } from './courier'

const shadowMap = () => radial('#10233e', 0.42)
export class Pilot {
  group = new T.Group()
  body = new T.Group()
  head: T.Mesh
  arms: T.Mesh[] = []
  legs: T.Mesh[] = []
  boots: T.Sprite[] = []
  scarf: T.Mesh<T.BufferGeometry>
  rest: Float32Array
  shadow: T.Mesh
  step = 0
  motion = 0
  compress = 0
  wasGround = true
  private air = 0
  private dash = 0
  private glide = 0
  private slide = 0
  constructor(parent: T.Group, lib: Library) {
    parent.add(this.group)
    this.group.add(this.body)
    this.group.scale.setScalar(0.9)
    lib.model(this.body, 'torso')
    this.head = lib.model(this.body, 'helmet', [0, 0.988, 0.013])
    const plasma = radial('#00cfff', 0.12)
    for (const d of [-1, 1]) {
      this.arms.push(lib.model(this.body, 'arm', [d * 0.365, 0.4, 0]))
      const leg = lib.model(this.body, 'leg', [d * 0.173, 0, 0])
      this.legs.push(leg)
      this.boots.push(billboard(leg, plasma, 0, -0.57, -0.27, 0.4, 0.4, 1, true))
    }
    this.scarf = lib.model(this.body, 'scarf', [0.016, 0.508, -0.208])
    this.scarf.geometry = this.scarf.geometry.clone()
    const attribute = this.scarf.geometry.getAttribute('position')
    this.rest = Float32Array.from({ length: attribute.count * 3 }, (_, i) =>
      attribute.getComponent(Math.floor(i / 3), i % 3),
    )
    this.shadow = shape(
      parent,
      unitPanel,
      new T.MeshBasicMaterial({ map: shadowMap(), transparent: true, depthWrite: false, opacity: 0.82 }),
    )
    this.shadow.rotation.x = -Math.PI / 2
    this.shadow.scale.set(1.49, 1.09, 1)
    this.reset()
  }
  reset() {
    this.group.rotation.y = Math.PI
    this.motion = 0
    this.compress = 0
    this.air = this.dash = this.glide = this.slide = 0
    this.wasGround = true
  }
  update(p: View, t: number, dt: number, position: Vec) {
    const vel = Math.hypot(p[3], p[5]),
      ground = p[6] > 0
    const stride = clamp(vel / 6, 0, 1)
    this.motion += (stride - this.motion) * (1 - Math.exp(-dt * 16))
    this.group.position.set(...position)
    if (vel > 0.3) {
      const goal = Math.atan2(p[3], p[5])
      const d = goal - this.group.rotation.y
      this.group.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt * 18))
    }
    if (!this.wasGround && ground) this.compress = 0.12
    this.compress = Math.max(0, this.compress - dt * 1.25)
    this.wasGround = ground
    this.step += dt * (6 + Math.min(vel, 13) * 1.25)
    const run = Math.sin(this.step) * this.motion,
      bob = Math.sin(t * 2.62) * 0.019
    const blend = 1 - Math.exp(-dt * 22)
    this.air += ((ground ? 0 : 1) - this.air) * blend
    this.dash += ((p[10] > 0 ? 1 : 0) - this.dash) * blend
    this.slide += ((p[30] > 0 ? 1 : 0) - this.slide) * blend
    this.glide += ((!ground && p[4] < -0.5 && p[4] >= -3.7 ? 1 : 0) - this.glide) * blend
    const air = this.air,
      dash = this.dash,
      glide = this.glide,
      slide = this.slide
    this.body.position.y =
      0.756 + (1 - air) * (Math.abs(run) * 0.089 + bob - this.compress - 0.27 * slide) + air * 0.054
    this.body.rotation.set(
      0.9 * dash + (1 - dash) * (0.68 * slide + (1 - slide) * 0.19 * this.motion),
      run * 0.114,
      (1 - air) * -run * 0.064 + air * 0.09 * Math.sin(t * 6),
    )
    this.head.rotation.set(
      -this.body.rotation.x * 0.7 + 0.01 + 0.03 * Math.sin(t * 1.9),
      -run * 0.086 + Math.sin(t * 1.09) * 0.08,
      -this.body.rotation.z * 0.52,
    )
    for (let j = 0; j < 2; j++) {
      const d = j ? 1 : -1
      this.arms[j].rotation.set(
        (1 - air) * (d * run * 0.92 - 0.04) + air * (1.5 * dash + (1 - dash) * (d * 0.75 + 0.2)),
        0,
        d * (0.25 + 0.73 * air + 0.46 * glide),
      )
      this.legs[j].rotation.set(
        -1.12 * slide +
          (1 - slide) * ((1 - air) * (-d * run * 0.973 - 0.045 - bob * 3) + air * (d * 0.72 + 0.1)),
        0,
        d * (0.09 + this.compress * 0.46),
      )
      this.boots[j].material.opacity = 0.14 * dash + 0.86 * air + (1 - air) * (0.23 + this.motion * 0.38)
      this.boots[j].scale.setScalar(0.53 + 0.6 * dash)
    }
    const att = this.scarf.geometry.getAttribute('position')
    for (let j = 0; j < att.count; j++) {
      const x = this.rest[j * 3],
        y = this.rest[j * 3 + 1],
        z = this.rest[j * 3 + 2],
        u = -z / 1.6
      att.setXYZ(
        j,
        x + u * 0.183 * Math.sin(t * 4.6 - u * 5),
        y + 0.155 * u * Math.sin(t * 6.9 - u * 7) + 0.19 * u * this.motion,
        z,
      )
    }
    att.needsUpdate = true
    this.scarf.rotation.set(-0.08 - this.motion * 0.197, -0.84 + this.motion * 0.42, 0.027)
    this.shadow.visible = p[19] > -999
    this.shadow.position.set(position[0], p[19] + 0.024, position[2])
    ;(this.shadow.material as T.MeshBasicMaterial).opacity = clamp(0.79 - (p[1] - p[19]) * 0.135, 0.26, 0.79)
  }
}
export class Fleet {
  root = new T.Group()
  version = -1
  groups: (Itinerary & { near: T.InstancedMesh; far: T.InstancedMesh; count: number })[] = []
  route: T.Line | null = null
  private matrix = new T.Object3D()
  private trace?: number[]
  private lastFar = -1
  constructor(
    parent: T.Group,
    private lib: Library,
    private id: number,
  ) {
    parent.add(this.root)
  }
  rebuild(g: Session) {
    if (this.version === g.networkRevision) return
    this.version = g.networkRevision
    const l = g.state.lines[this.id]
    // Adopting a faster route changes the clock, not the model's GPU
    // buffers. Reuse the existing draw whenever its allocation still fits.
    const spare = new Map(this.groups.map((o) => [o.type, o]))
    this.groups = []
    const models = l?.fleet.filter((n) => n > 0).length || 1
    l?.fleet.forEach((n, i) => {
      if (!n || !l.active || !allowed(g.state, l, i)) return
      const { cycle, recall, pace, plan } = performanceFor(g.core, g.state, this.id, l, i)
      const u = couriers[i]
      // Give each model its own flight altitude. A very dense running line
      // turns into multiple streams, with a bounded number of representatives.
      const count = Math.min(n, Math.ceil(440 / models), 220)
      const cached = spare.get(i)
      if (cached && cached.far.instanceMatrix.count >= count) {
        Object.assign(cached, { count, cycle, recall, pace, plan })
        this.groups.push(cached)
        spare.delete(i)
        return
      }
      const near = new T.InstancedMesh(this.lib.geometry(u.id), this.lib.skin, Math.min(count, 12))
      const far = new T.InstancedMesh(this.lib.geometry(u.id + '_far'), this.lib.skin, count)
      near.frustumCulled = far.frustumCulled = false
      near.castShadow = true
      this.root.add(near, far)
      this.groups.push({ type: i, near, far, count, cycle, recall, pace, plan })
    })
    for (const o of spare.values()) {
      this.root.remove(o.near, o.far)
      o.near.dispose()
      o.far.dispose()
    }
    if (this.trace === l?.best.path) return
    this.trace = l?.best.path
    if (this.route) {
      this.root.remove(this.route)
      this.route.geometry.dispose()
      ;(this.route.material as T.Material).dispose()
      this.route = null
    }
    if (!l) return
    const vertices = []
    for (let i = 0; i < l.best.path.length; i += 5)
      vertices.push(vec(l.best.path[i + 1], l.best.path[i + 2] + 0.68, l.best.path[i + 3]))
    this.route = new T.Line(
      new T.BufferGeometry().setFromPoints(vertices),
      new T.LineDashedMaterial({
        color: [0x26fff0, 0xffba3d, 0x9b98ff, 0xff7ed5][this.id % 4],
        transparent: true,
        opacity: 0.8,
        dashSize: 0.75,
        gapSize: 0.32,
      }),
    )
    this.route.computeLineDistances()
    this.root.add(this.route)
  }
  tick(g: Session, t: number, cam: T.Camera, show: boolean, span: Span, selection?: Selection) {
    this.rebuild(g)
    if (this.route) this.route.visible = show
    const l = g.state.lines[this.id]
    if (!l) return
    const eye = cam.position.z - span.offset[2]
    const gap = Math.max(0, eye, span.r.blocks[span.r.finish].at[2] - eye)
    if (span.row !== 0 && gap > 25 && t - this.lastFar < 0.083) return
    this.lastFar = t
    const obj = this.matrix
    const density = densityFor(l)
    for (const group of this.groups) {
      const { type, near, far, count } = group
      const target = selection && selection.id === this.id && selection.type === type ? selection : undefined
      near.visible = far.visible = !selection?.solo || !!target
      if (!near.visible) continue
      let a = 0,
        b = 0
      const total = l.fleet[type]
      // Draw the selected individual first, even if they would normally fall
      // between samples in a very large fleet. Keep the instance budget fixed.
      const selected = target ? Math.floor((target.index * count) / total) : -1
      const limit = selection?.solo ? 1 : count
      for (let j = 0; j < limit; j++) {
        const slot = j === selected ? 0 : j
        const unit = target && j === 0 ? target.index : Math.ceil((slot * total) / count)
        courierPose(g.core, group, unit, total, density, t, obj)
        const tracked = target && j === 0
        if (!tracked) {
          const scale = this.lib.sight.traffic(obj.position, span.offset)
          if (scale < 0.035) continue
          if (scale < 1) {
            obj.scale.multiplyScalar(scale)
            obj.updateMatrix()
          }
        }
        if (
          tracked ||
          (span.row === 0 &&
            a < near.instanceMatrix.count &&
            obj.position.distanceToSquared(cam.position) < 340)
        )
          near.setMatrixAt(a++, obj.matrix)
        else far.setMatrixAt(b++, obj.matrix)
      }
      near.count = a
      far.count = b
      near.instanceMatrix.needsUpdate = true
      far.instanceMatrix.needsUpdate = true
    }
  }
}
