import * as T from 'three'
import { Library, Batch, disposeTree, disc, pebble, rect, TAU } from './art'
import { random } from '../core'
import { getRoute, fillTiles, ENDLESS, DAILY } from '../../worlds/routes'
import { orbitCost } from '../../game/modes'
import type { Span } from '../../worlds/stream'
import type { Session } from '../../game/session'
import { sectors } from '../../worlds/climate'
import { Course } from './level'
import { District } from './district'
import { Fleet } from './pilot'
import type { Selection } from './courier'
import { lane } from '../../worlds/topology'

function distant(root: T.Group, lib: Library, a: Span) {
  const batch = new Batch(lib)
  const r = a.r
  for (let i = 1; i < r.finish; i++) {
    const b = r.blocks[i],
      [w, d] = b.size
    batch.put(b.kind === 'field' ? 'pad_far' : 'deck_far', ...b.at, w, 3.3, d, 0xffffff, 0, 0, 0, true, false)
  }
  for (const [x, y, z] of r.pickups)
    batch.put('crystal_far', x, y + 0.18, z, 0.78, 0.86, 0.78, 0xffdb33, 0, 0, 0, false, false)
  if (lane(r.id) !== 1) {
    const p = r.blocks[a.row < 0 ? 0 : r.finish].at
    batch.put('deck_far', ...p, 10, 5, 8.6)
    batch.put('gate_far', p[0], p[1] + 2.345, p[2], 5.76, 5.76, 5.76)
  }
  batch.bake(root)
}

function station(root: T.Group, lib: Library, a: Span) {
  // A shared hub is visible from every approach. The central gate and both
  // launch arrows remain in place when the active courier path changes.
  const cl = sectors[a.r.sector],
    rng = random(a.id * 555 + 877)
  const batch = new Batch(lib)
  batch.put(disc, 0, -0.95, 0, 11.49, 0.99, 10.48, cl.turf)
  for (let j = 0; j < 17; j++) {
    const ang = (j * TAU) / 17
    batch.put(
      pebble,
      4.35 * Math.sin(ang),
      -3.87,
      3.49 * Math.cos(ang),
      1.76,
      3.47 + rng() * 0.43,
      1.82,
      j % 2 ? cl.rock : cl.shade,
      ang,
    )
    if (j % 3 === 0)
      batch.put(
        rect,
        5.65 * Math.sin(ang),
        -1.23,
        4.96 * Math.cos(ang),
        0.74,
        0.13,
        0.74,
        cl.signal,
        ang,
        0,
        0,
        false,
      )
  }
  batch.put('reactor', 0, -6.32, 0, 6.21, 7.32, 6.21)
  batch.bake(root)
  const ring = lib.model(root, 'gate', [0, 0.03, 0], [4.75, 4.75, 1.11])
  ring.rotation.x = -Math.PI / 2
}
class Chunk {
  root = new T.Group()
  far = new T.Group()
  near?: T.Group
  course?: Course
  fleet?: Fleet
  district?: District
  constructor(
    stage: T.Group,
    private lib: Library,
    public span: Span,
  ) {
    stage.add(this.root)
    this.root.add(this.far)
    distant(this.far, lib, span)
    if (span.r.sector === 2 && lane(span.id) !== 1) {
      // A pair of trees marks the Canopy station from either direction.
      // Draw them with the next district's foliage material on approach,
      // before the first shadowed forest is needed at the landing itself.
      const verge = new Batch(lib)
      verge.put('pine', -4.87, -0.47, 0.55, 2.65, 2.95, 2.65)
      verge.put('pine', 4.91, -0.47, -0.36, 2.13, 2.4, 2.13)
      verge.bake(this.root)
    }
  }
  warm(g: Session) {
    if (this.near) return
    const group = (this.near = new T.Group())
    this.root.add(group)
    this.course = new Course(group, this.lib, g, this.span.r)
    this.fleet = new Fleet(group, this.lib, this.span.id)
  }
  tick(
    g: Session,
    t: number,
    dt: number,
    cam: T.Camera,
    show: boolean,
    free: boolean,
    inspection?: Selection,
  ) {
    const a = this.span
    this.root.position.fromArray(a.offset)
    const end = a.r.blocks[a.r.finish].at
    const z = cam.position.z - a.offset[2]
    const d = a.row === 0 ? 0 : Math.max(z, 0, end[2] - z)
    this.root.visible = d < 187
    if (!this.root.visible) return
    // Stagger the two sides of a fork, so both detailed batches don't
    // need to be uploaded to the GPU on the very same frame.
    if ((a.row === 0 || d < (a.primary ? 32 : 26)) && !this.near) this.warm(g)
    this.far.visible = !this.near || d > 48
    if (!this.near) return
    this.near.visible = !this.far.visible
    if (!this.near.visible) return
    // Lighting towers and the parallax skyline follow the near platforms
    // on a separate frame, instead of creating every render object at once.
    if (!this.district && lane(a.id) !== 1 && (a.row === 0 || d < 28)) {
      this.district = new District(this.near, this.lib, g, a.r)
      if (a.id > 0 && a.id < 1e6) station(this.near, this.lib, a)
    }
    this.course!.tick(t, g, cam, !free, a)
    this.district?.tick(g, t, dt, a.id)
    this.fleet!.tick(g, t, cam, show, a, inspection)
  }
  release() {
    disposeTree(this.root, this.lib)
  }
}
export class StreamingScene {
  chunks = new Map<number, Chunk>()
  private rev = -1
  private horizon?: Span
  inspection?: Selection
  // Keep a constant light count to avoid shader recompilation whenever
  // a powered route enters the camera's range. The two closest lamps win.
  private pool = [new T.PointLight(0xffffff, 0, 12), new T.PointLight(0xffffff, 0, 12)]
  private source = new T.Vector3()
  constructor(
    private stage: T.Group,
    private lib: Library,
  ) {
    stage.add(...this.pool)
  }
  private illuminate(cam: T.Camera) {
    const pair = this.pool
    let nearest = Infinity,
      second = Infinity
    pair[0].intensity = pair[1].intensity = 0
    for (const chunk of this.chunks.values()) {
      if (!chunk.root.visible || !chunk.near?.visible || !chunk.district?.power.visible) continue
      for (const lamp of chunk.district.lights) {
        this.source.addVectors(chunk.root.position, lamp.position)
        const d = this.source.distanceToSquared(cam.position)
        if (d >= second) continue
        const first = d < nearest
        if (first) {
          pair[1].position.copy(pair[0].position)
          pair[1].intensity = pair[0].intensity
          pair[1].color.copy(pair[0].color)
          second = nearest
          nearest = d
        } else second = d
        const light = pair[first ? 0 : 1]
        light.position.copy(this.source)
        light.intensity = lamp.intensity
        light.color.copy(lamp.color)
      }
    }
  }
  // The last switch reveals a view into Deep orbit. Prepare the meshes
  // on approach, but hand its collision surfaces to the simulation only
  // after the player has recorded the required delivery. The temporary
  // span lives outside the collision buffer, so it can't unlock a gate.
  private preview(g: Session) {
    const id = g.route.id
    if (id < 79 || id >= DAILY - 1 || g.stream.spans.some((a) => a.row === 1)) return
    if (id === 79 ? !g.switched : Math.max(...g.state.rates) < orbitCost(id)) {
      if (this.horizon) {
        this.chunks.get(this.horizon.id)?.release()
        this.chunks.delete(this.horizon.id)
        this.horizon = undefined
      }
      return
    }
    if (!this.horizon) {
      const r = getRoute(id === 79 ? ENDLESS : id + 1)
      const span: Span = {
        id: r.id,
        r,
        first: -1000,
        offset: g.finish,
        row: 1,
        primary: true,
        tiles: new Float64Array(r.blocks.length * 12),
      }
      this.horizon = span
      this.chunks.set(span.id, new Chunk(this.stage, this.lib, span))
    }
    const a = this.horizon
    fillTiles(a.r, a.tiles, g.time, false, a.offset)
  }
  tick(g: Session, t: number, dt: number, cam: T.Camera, show: boolean, free: boolean) {
    if (this.rev !== g.stream.revision) {
      this.horizon = undefined
      this.rev = g.stream.revision
      for (const [id, entry] of this.chunks) {
        if (!g.stream.spans.some((q) => q.id === id)) {
          entry.release()
          this.chunks.delete(id)
        }
      }
      for (const span of g.stream.spans) {
        let chunk = this.chunks.get(span.id)
        if (!chunk) {
          chunk = new Chunk(this.stage, this.lib, span)
          this.chunks.set(span.id, chunk)
        }
        chunk.span = span
      }
    }
    this.preview(g)
    for (const chunk of this.chunks.values()) chunk.tick(g, t, dt, cam, show, free, this.inspection)
    this.illuminate(cam)
  }
}
