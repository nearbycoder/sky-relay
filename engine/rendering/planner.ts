import * as T from 'three'
import type { Viewport } from './renderer'
import { Batch, vec, rect, disposeTree, shape, radial, billboard } from './art'
import { type Route } from '../../worlds/routes'
import { type Vec, clamp } from '../core'
import { type Progress, type Line } from '../../game/state'
import { type Session } from '../../game/session'
import { siteFor, routeFor } from '../../game/infrastructure'
import { couriers, performanceFor } from '../../game/automation/network'
import { Equipment } from './equipment'
import { $, $$ } from '../../website/shared'

// A second camera shares the WebGPU device and Bloodshot library. The pilot's
// live world stays intact even when inspecting a courier in another district.
export class Planner {
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(42, 1, 0.1, 650)
  root = new T.Group()
  yaw = 1.19
  pitch = 0.68
  zoom = 1
  drag?: { pointer: number; x: number; y: number }
  focus = new T.Vector3()
  centre = new T.Vector3()
  radius = 10
  markers: Vec[] = []
  selected = -1
  follow = false
  pods: {
    obj: T.Mesh
    phase: number
    pace: number
    cycle: number
    path: number[]
    returnTime: number
    type: number
  }[] = []
  cursor?: T.Mesh
  r!: Route
  motion = 0
  constructor(
    private view: Viewport,
    private g: Session,
  ) {
    const key = new T.DirectionalLight(0xffeacc, 2.72)
    key.position.set(-5, 11, 6)
    this.scene.add(key, new T.HemisphereLight(0xd3eaff, 0x486ebe, 1.75))
    this.scene.background = new T.Color(0x071c35)
    this.scene.fog = new T.FogExp2(0x081e3c, 0.0028)
    this.scene.add(this.root)
  }
  get lib() {
    return this.view.lib
  }
  get points() {
    return this.markers
  }
  reset() {
    this.yaw = 1.19
    this.pitch = 0.68
    this.zoom = 1
    this.follow = false
  }
  clear() {
    disposeTree(this.root, this.lib)
    this.root = new T.Group()
    this.scene.add(this.root)
    this.markers = []
    this.pods = []
    this.cursor = undefined
  }
  preview(
    s: Progress,
    id: number,
    line: Line | undefined,
    focus: number,
    commandIndices: number[],
    build: string,
    roster = -1,
  ) {
    this.clear()
    const r = (this.r = routeFor(s, id)),
      lib = this.lib
    const group = this.root
    const route = new T.Box3()
    const batch = new Batch(lib)
    const yellow = new T.MeshBasicMaterial({ color: 0xffbe2e })
    for (const [i, b] of r.blocks.entries()) {
      const [x, y, z] = b.at,
        [w, d] = b.size
      const active = i <= r.finish || b.tag === 'made'
      if (active) route.expandByPoint(vec(...b.at))
      const pad = ['boost', 'field', 'secret'].includes(b.kind)
      if (b.tag === 'trail' || b.tag === 'hollow') continue
      batch.put(
        pad ? 'pad' : 'deck',
        x,
        y,
        z,
        w,
        b.kind === 'wall' ? 28 : 3.3,
        d,
        active ? 0xffffff : 0x7393c6,
      )
      if (active) {
        for (const side of [-1, 1])
          batch.put(
            rect,
            x + side * w * 0.465,
            y + 0.048,
            z,
            0.094,
            0.096,
            d * 0.82,
            b.tag === 'made' ? 0x66ffb8 : 0x69dbef,
            0,
            0,
            0,
            false,
          )
      }
      if (b.hazard) batch.put('sweeper', x, y + 0.54, z, w, 4, 4)
      if (i === r.finish) batch.put('gate', x, y + 2.43, z, 5.82, 5.82, 5.82)
      if (i === 0) batch.put('terminal', x - 3.6, y, z - 1.51, 1, 1, 1)
      if (i > 0 && i < r.finish) batch.put('crystal', x, y + 1.02, z, 0.7, 0.7, 0.7, 0xffed55, 0, 0, 0, false)
    }
    batch.bake(group)
    new Equipment(group, lib, { state: s, route: r }, r)
    route.getCenter(this.centre)
    const box = route.getSize(new T.Vector3())
    this.radius = Math.max(17, box.length() * 0.67 + 6)
    const floor = new T.GridHelper(480, 120, 0x275585, 0x163c60)
    floor.position.set(0, route.min.y - 3.6, this.centre.z)
    group.add(floor)
    const path = (points: Vec[], color: number, thickness = 0.091, alpha = 1) => {
      if (points.length < 2) return
      const spline = new T.CatmullRomCurve3(
        points.map((p) => vec(...p)),
        false,
        'centripetal',
      )
      const tube = new T.TubeGeometry(
        spline,
        Math.min(650, Math.max(40, points.length * 2)),
        thickness,
        6,
        false,
      )
      const material = new T.MeshBasicMaterial({ color, transparent: alpha < 1, opacity: alpha })
      shape(group, tube, material)
    }
    const trace = (line: Line, old = false) => {
      const pts: Vec[] = []
      const raw = (old ? line.previous! : line.best).path
      for (let i = 0; i < raw.length; i += 5) pts.push([raw[i + 1], raw[i + 2] + 0.85, raw[i + 3]])
      path(pts, old ? 0xff9468 : 0x44f8ef, old ? 0.061 : 0.121, old ? 0.55 : 1)
    }
    if (line && !build) {
      if (line.previous) trace(line, true)
      trace(line)
      for (const at of commandIndices) {
        const i = at * 5
        this.markers.push([line.best.path[i + 1], line.best.path[i + 2] + 0.98, line.best.path[i + 3]])
      }
      if (line.to >= 0 && line.share > 0) {
        const [x, y, z] = r.blocks[r.finish].at
        const target: Vec = [x + 8.6, y + 4, z - 5]
        path([[x, y + 2, z], [x + 2, y + 3.4, z - 3.6], target], 0xff93eb, 0.19)
        lib.model(group, 'gate', target, [3.45, 3.45, 3.45])
      }
      const preview = !line.fleet.some(Boolean)
      line.fleet.forEach((n, type) => {
        if (roster !== -1 && roster !== type) return
        if (preview && type === 0) n = 1
        const count = Math.min(7, n)
        if (!count) return
        const info = performanceFor(this.g.core, s, id, line, type)
        for (let j = 0; j < count; j++) {
          const obj = lib.model(group, couriers[type].id)
          obj.scale.setScalar(1.14)
          this.pods.push({
            obj,
            phase: j / count + type * 0.22,
            pace: info.pace,
            cycle: info.cycle,
            path: info.plan.path,
            returnTime: info.recall,
            type,
          })
        }
      })
    } else {
      const centres = r.blocks.slice(0, r.finish + 1).map((b) => [b.at[0], b.at[1] + 0.53, b.at[2]] as Vec)
      path(centres, 0x4ce1ff, 0.061, 0.65)
      for (let i = 0; i < r.finish; i++) {
        const pos = siteFor(r, i, build)
        if (build === 'anchor') pos[1] += 5
        this.markers.push(pos)
      }
      const pos = this.markers[focus]
      if (pos) {
        const ghost = lib.model(
          group,
          build === 'portal'
            ? 'gate'
            : build === 'processor'
              ? 'reactor'
              : ['launch', 'gravity'].includes(build)
                ? 'pad'
                : 'deck',
          pos,
          [3.4, 2.5, 3.45],
        )
        ;(ghost as T.Mesh).material = new T.MeshBasicMaterial({
          color: 0x2ecbfc,
          transparent: true,
          opacity: 0.38,
          depthWrite: false,
        })
        if (build === 'portal') ghost.position.y += 1.35
      }
    }
    const selected = this.markers[focus]
    if (selected) {
      this.cursor = shape(group, new T.TorusGeometry(1.22, 0.13, 8, 48), yellow, ...selected)
      this.cursor.rotation.x = Math.PI / 2
      billboard(group, radial('#ffb527', 0.12), ...selected, 3.42, 3.42, 0.86, true)
    }
    this.selected = focus
  }
  orbit(dx: number, dy: number) {
    this.yaw -= dx * 0.008
    this.pitch = clamp(this.pitch + dy * 0.006, 0.051, 1.51)
  }
  scale(delta: number) {
    this.zoom = clamp(this.zoom * Math.exp(-delta * 0.0015), 0.47, 6)
  }
  tick(dt: number) {
    this.motion += dt
    const width = innerWidth,
      height = innerHeight
    const panel = $<HTMLElement>('#screen .bench')
    if (!panel) return
    const rect = panel.getBoundingClientRect()
    const small = width <= 720 || (height < 490 && width < 650)
    const cw = Math.max(1, small ? width : width - rect.right),
      ch = Math.max(1, small ? rect.top : height - 55)
    const ox = small ? 0 : rect.right,
      oy = small ? 0 : 42
    this.camera.setViewOffset(cw, ch, -ox, -oy, width, height)
    const focus = this.focus.copy(this.centre)
    const selected = this.markers[this.selected]
    if (selected) focus.lerp(vec(...selected), clamp((this.zoom - 1) * 0.53, 0, 1))
    const ratio = Math.max(1, ch / cw)
    const d = (this.radius * (1.38 + 0.45 * ratio)) / this.zoom
    this.camera.position
      .set(
        Math.cos(this.pitch) * Math.sin(this.yaw),
        Math.sin(this.pitch),
        Math.cos(this.pitch) * Math.cos(this.yaw),
      )
      .multiplyScalar(d)
      .add(focus)
    this.camera.lookAt(focus)
    this.camera.updateMatrixWorld()
    const buttons = $$<HTMLElement>('.point-holder button', panel.parentElement!)
    for (let i = 0; i < buttons.length; i++) {
      const point = this.markers[i]
      if (!point) continue
      const v = vec(...point).project(this.camera)
      const x = ((v.x + 1) * width) / 2,
        y = ((1 - v.y) * height) / 2
      buttons[i].style.transform =
        'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-50%)'
      buttons[i].hidden = v.z > 1 || v.z < 0 || x < ox + 8 || x > width - 12 || y < oy + 8 || y > oy + ch - 6
    }
    if (this.cursor) this.cursor.scale.setScalar(1 + 0.1 * Math.sin(this.motion * 3.9))
    for (const pod of this.pods) {
      const phase = (this.motion + pod.cycle * pod.phase) % pod.cycle
      const time = Math.min(pod.path[pod.path.length - 5], phase * pod.pace)
      const v = this.g.core.sample(pod.path, time)
      pod.obj.position.set(v[0], v[1] + 1.6, v[2])
      pod.obj.rotation.y = Math.atan2(v[3], v[5])
      if (phase > pod.cycle - pod.returnTime) {
        const u = 1 - (pod.cycle - phase) / pod.returnTime
        pod.obj.position.lerp(vec(0, 1.5, 1), u)
        pod.obj.position.y += Math.sin(u * Math.PI) * 4.7
      }
    }
    this.view.render.render(this.scene, this.camera)
  }
}
