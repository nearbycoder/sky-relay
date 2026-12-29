import { type Core, type Vec, type View, dist, STEP } from '../engine/core'
import { type Progress } from '../game/state'
import { routeFor } from '../game/infrastructure'
import { fillTiles, getRoute, ENDLESS, DAILY, type Route } from './routes'
import { adjacent, paths, junction, twin, lane } from './topology'
import { islandPlan, type IslandPlan, apron } from './islands'

export interface Span {
  id: number
  r: Route
  offset: Vec
  first: number
  tiles: View
  row: number
  primary: boolean
}
export function worldPoint(span: Span, at: Vec): Vec {
  return [at[0] + span.offset[0], at[1] + span.offset[1], at[2] + span.offset[2]]
}
export function canReach(s: Progress, id: number) {
  if (id < 0 || id >= DAILY) return false
  if (s.mode === 'Sandbox' && id < 80) return true
  if (s.mode === 'Endless' && id < ENDLESS) return false
  if (id >= ENDLESS) return s.opened.includes(id)
  return s.opened.includes(Math.floor(id / 10) * 10)
}
export function worldConnected(s: Progress) {
  return s.mode !== 'Daily Network' && s.mode !== 'Custom'
}
export function upcoming(s: Progress, id = s.route) {
  if (!worldConnected(s)) return []
  return adjacent(id, 1).filter((k) => canReach(s, k))
}
export class WorldStream {
  spans: Span[] = []
  count = 0
  deckCount = 0
  land!: IslandPlan
  revision = 0
  shift: Vec = [0, 0, 0]
  get current() {
    return this.spans[0]
  }
  constructor(public core: Core) {}
  // Positions remain in a small local frame. Rebasing both the observer and
  // all neighbouring chunks by the same offset leaves every pixel continuous.
  rebuild(s: Progress, r: Route, t: number, switched = false, offset?: Vec) {
    const oldGround = this.core.player[6] - this.deckCount
    const oldLand = this.land
    this.count = 0
    const prior = this.spans
    this.spans = []
    if (offset) {
      for (let k = 0; k < 3; k++) this.shift[k] += offset[k]
    } else this.shift = [0, 0, 0]
    const add = (id: number, delta: Vec, row: number, primary: boolean) => {
      const prev = prior.find((p) => p.id === id)
      const route = id === r.id ? r : offset && prev ? prev.r : routeFor(s, id)
      const first = this.count
      this.count += route.blocks.length
      if (this.count * 12 > this.core.tiles.length) throw Error('Too many platforms in the active world')
      this.spans.push({
        id,
        r: route,
        offset: delta,
        first,
        row,
        primary,
        tiles: this.core.tiles.subarray(first * 12, this.count * 12),
      })
    }
    add(r.id, [0, 0, 0], 0, true)
    if (worldConnected(s)) {
      const j = junction(r.id),
        other = twin(r.id)
      if (other >= 0) add(other, [0, 0, 0], 0, false)
      for (const dir of [-1, 1]) {
        let pos: Vec = [0, 0, 0]
        for (let n = 1; n <= 2; n++) {
          const index = j + dir * n
          const group = paths(index)
          if (!group.length || !canReach(s, group[0])) break
          const ref = getRoute(paths(dir < 0 ? index : index - 1)[0])
          const end = ref.blocks[ref.finish].at
          pos = [pos[0] + dir * end[0], pos[1] + dir * end[1], pos[2] + dir * end[2]]
          if (n > 1 && Math.abs(pos[2]) > 205) break
          group.forEach((k, i) => add(k, pos, dir * n, i === 0))
        }
      }
    }
    this.deckCount = this.count
    if (
      !oldLand ||
      oldLand.variant !== s.variant ||
      oldLand.sector !== r.sector ||
      Math.abs(this.shift[2] - oldLand.origin[2]) > 125 ||
      (!offset && (oldLand.id !== r.id || oldLand.origin[2] !== 0))
    ) {
      const points = this.spans.flatMap((a) => a.r.blocks.map((b) => worldPoint(a, b.at)))
      this.land = islandPlan(r, points, this.shift, s.variant)
    }
    this.addGround()
    // Opening a neighbouring span or adding a bridge may renumber the
    // ground after the decks. Never inherit an unrelated lift's motion.
    if (oldLand && oldGround > 0 && offset) {
      this.core.player[6] =
        oldLand === this.land && oldGround <= oldLand.islands.length ? this.deckCount + oldGround : 0
    }
    this.tick(t, switched, true)
    this.revision++
  }
  private addGround() {
    const { origin, islands } = this.land
    const ground = (x: number, y: number, z: number, rx: number, rz: number) => {
      const i = this.count++ * 12
      if (i + 12 > this.core.tiles.length) throw Error('Too many surfaces in the active world')
      this.core.tiles.set([x, y, z, rx, rz, 0, 0, 0, 6, 0, 0, 1], i)
    }
    for (const { at, radius, depth } of islands)
      ground(
        at[0] + origin[0] - this.shift[0],
        at[1] + origin[1] - this.shift[1],
        at[2] + origin[2] - this.shift[2],
        radius,
        depth,
      )
    for (const { id, offset } of this.spans)
      if (lane(id) !== 1 && id > 0 && id < DAILY)
        ground(offset[0], offset[1] + apron.y, offset[2], apron.radius, apron.depth)
  }
  tick(t: number, switched: boolean, zero = false) {
    for (const a of this.spans) {
      fillTiles(a.r, a.tiles, t, a === this.current && switched, a.offset)
      // Only one copy of a shared landing participates in collision.
      if (!a.primary || a.row > 0) a.tiles[11] = 0
      if (!a.primary || a.row < 0) a.tiles[a.r.finish * 12 + 11] = 0
      if (zero) {
        for (let j = 0; j < a.r.blocks.length; j++) a.tiles.fill(0, j * 12 + 5, j * 12 + 8)
      }
    }
  }
  // Only queried after a long fall. Give a pilot steering onto a lower
  // deck (or a lift travelling under them) time to reach the landing.
  landingBelow() {
    const { player: p, tiles } = this.core
    if (p[19] > -999) return true
    const lookAhead = 0.2,
      reach = 0.5 + p[27] * lookAhead,
      steps = lookAhead / STEP
    for (let i = 0; i < this.count * 12; i += 12) {
      if (!tiles[i + 11] || tiles[i + 1] > p[1]) continue
      if (
        Math.abs(tiles[i] - p[0]) <= tiles[i + 3] + reach + Math.abs(tiles[i + 5]) * steps &&
        Math.abs(tiles[i + 2] - p[2]) <= tiles[i + 4] + reach + Math.abs(tiles[i + 7]) * steps
      )
        return true
    }
    return false
  }
  support(cell: number) {
    if (cell <= 0) return
    const n = cell - 1
    const span = this.spans.find((s) => s.first <= n && n < s.first + s.r.blocks.length)
    if (!span) return
    return { span, index: n - span.first }
  }
  // Project a point onto the nearest piece of walkway for travel cues.
  nearest(p: ArrayLike<number>, dir = 1) {
    let best = Infinity,
      choice = this.current
    for (const q of this.spans) {
      if (dir && Math.sign(q.row) !== Math.sign(dir)) continue
      for (let i = 1; i < q.r.finish; i++) {
        const d = dist(q.tiles.subarray(i * 12, i * 12 + 3), p)
        if (d < best) {
          best = d
          choice = q
        }
      }
    }
    return choice
  }
}
