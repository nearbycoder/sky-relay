import { type Core, type Vec, type View, dist } from '../engine/core'
import { type Progress } from '../game/state'
import { routeFor } from '../game/infrastructure'
import { fillTiles, getRoute, ENDLESS, DAILY, type Route } from './routes'
import { adjacent, paths, junction, twin } from './topology'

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
  revision = 0
  shift: Vec = [0, 0, 0]
  get current() {
    return this.spans[0]
  }
  constructor(public core: Core) {}
  // Positions remain in a small local frame. Rebasing both the observer and
  // all neighbouring chunks by the same offset leaves every pixel continuous.
  rebuild(s: Progress, r: Route, t: number, switched = false, offset?: Vec) {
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
    this.tick(t, switched, true)
    this.revision++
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
