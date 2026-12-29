import { Core, dist, random, type Vec, type View } from '../engine/core'
import { hollow } from './hollows'
import { connect, lane } from './topology'
import { books, currencies, payouts } from './itineraries'
export type Kind =
  | 'start'
  | 'deck'
  | 'finish'
  | 'lift'
  | 'belt'
  | 'boost'
  | 'secret'
  | 'wall'
  | 'rail'
  | 'field'
  | 'phase'
  | 'plate'
  | 'build'
export interface Platform {
  at: Vec
  size: [number, number]
  kind: Kind
  drift?: Vec
  period?: number
  force?: [number, number]
  hazard?: boolean
  tag?: string
  target?: number
}
export interface Route {
  id: number
  name: string
  sector: number
  par: number
  pay: number
  resource: number
  blocks: Platform[]
  finish: number
  pickups: Vec[]
  anchors: Vec[]
  brief: string
  condition?: 'speed' | 'cargo' | 'switch' | 'chain'
}
export function block(
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  kind: Kind = 'deck',
  props: Partial<Platform> = {},
): Platform {
  return { at: [x, y, z], size: [w, d], kind, ...props }
}
export function sunrise(): Route {
  const blocks = [
    block(0, 0, 0, 11, 10, 'start'),
    block(0, 0.42, -8.7, 5.6, 4.8),
    block(1.06, 0.84, -15.33, 5.7, 5.1),
    block(0.25, 1.26, -22.1, 5.65, 5.0),
    block(0, 1.68, -29.85, 9, 7.75, 'finish'),
    block(-4.41, 3.19, -10.48, 5.2, 4.62, 'boost', { force: [3.55, -17.25] }),
    block(8.53, 2.74, -14.37, 3.38, 3.4, 'secret'),
  ]
  return {
    id: 0,
    sector: 0,
    name: 'Sunrise Steps',
    par: 5.2,
    pay: 42,
    resource: 0,
    blocks,
    finish: 4,
    anchors: [],
    pickups: [
      [0, 1.19, -8.7],
      [1.06, 1.61, -15.33],
      [0.25, 2.03, -22.1],
    ],
    brief: 'Jump the gaps and reach the glowing ring.',
  }
}
const cache = new Map<number, Route>()
export const SECTOR_COUNT = 8,
  ROUTE_COUNT = 80
export const ENDLESS = 1000,
  DAILY = 1000000,
  CUSTOM = 100000000
export function specialId(day: string) {
  return DAILY + Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000)
}
export function label(id: number) {
  if (id < 80) return books[Math.floor(id / 10)][id % 10][0]
  return id >= CUSTOM
    ? 'Custom dispatch'
    : id >= DAILY
      ? 'Daily dispatch'
      : 'Deep orbit ' + (id - ENDLESS + 1)
}
export function getRoute(id: number): Route {
  if (!Number.isSafeInteger(id) || id < 0 || (id >= 80 && id < ENDLESS) || id > 2e9)
    throw Error('Unknown route')
  const prior = cache.get(id)
  if (prior) return prior
  if (id === 0) {
    const r = hollow(sunrise())
    cache.set(0, r)
    return r
  }
  const dynamic = id >= ENDLESS
  const rand = random(id * 911 + 6737)
  const sector = dynamic ? (id >= DAILY ? Math.floor(rand() * 8) : 7) : Math.floor(id / 10)
  const tier = dynamic ? Math.floor(rand() * 10) : id % 10
  const [, shape, code, rule] = books[sector][tier]
  const extra = dynamic
    ? Array.from(
        { length: Math.min(13, id >= DAILY ? 3 : 2 + Math.floor((id - ENDLESS) / 5)) },
        () => '.=~p+i!'[Math.floor(rand() * 7)],
      ).join('')
    : ''
  const pattern = code + extra + '$'
  const result = connect(id, Core.active.layout(pattern, sector, shape, id * 23 + 12), shape)
  const blocks = [block(0, 0, 0, 11, 10, 'start')]
  const pickups: Vec[] = [],
    anchors: Vec[] = [],
    panels: Platform[] = []
  const condition = dynamic && rule === 'switch' ? 'switch' : rule
  const take = (i: number) => result.slice(i * 6, i * 6 + 3) as Vec
  let length = 0
  for (let i = 0; i < pattern.length; i++) {
    const op = pattern[i],
      [x, y, z] = take(i),
      w = result[i * 6 + 3],
      depth = result[i * 6 + 4]
    const a = result[i * 6 + 5],
      prev = blocks[i].at
    const kinds: Record<string, Kind> = {
      $: 'finish',
      '+': 'lift',
      '~': 'lift',
      '=': 'belt',
      w: 'deck',
      r: 'rail',
      p: 'phase',
      s: 'plate',
      g: 'field',
    }
    const kind = kinds[op] || 'deck'
    const b = block(x, y, z, w, depth, kind, { tag: op })
    length += dist(prev, b.at)
    if (op === '~') {
      b.drift = [2.27 + sector * 0.135, 0, 0.19]
      b.period = 3.2 + rand() * 2
    }
    if (op === '+') {
      b.drift = [0, 1.13 + rand() * 0.51, 0]
      b.period = 3.7 + rand() * 1.55
    }
    if (op === '!') b.hazard = true
    if (op === 'r' || op === '=') {
      const target = take(i + 1),
        d = Math.hypot(target[0] - x, target[2] - z)
      const f = op === 'r' ? 5.5 : 2.3
      b.force = [((target[0] - x) / d) * f, ((target[2] - z) / d) * f]
    }
    if (op === '@' || op === '_' || op === 'w') {
      anchors.push([(prev[0] + x) / 2, y + 5.9, (prev[2] + z) / 2])
    }
    if (op === 'w') {
      panels.push(block(x + Math.cos(a) * 3.58, y + 4.88, z + Math.sin(a) * 3.58, 1.35, 7.54, 'wall'))
    }
    blocks.push(b)
    if (op !== '$' && (i % 2 === 0 || op === 's' || (i === 1 && rule === 'cargo')))
      pickups.push([x, y + 0.8, z])
  }
  const finish = blocks.length - 1
  const mid = blocks[Math.floor(finish * 0.54)]
  const sign = lane(id) || (mid.at[0] >= 0 ? 1 : -1)
  const secret = block(mid.at[0] + sign * 6.87, mid.at[1] + 2.27, mid.at[2] - 0.5, 3.45, 3.45, 'secret')
  blocks.push(...panels, secret)
  // Elevated bypass between two nonadjacent main-line stations.
  const from = blocks[1].at,
    target = blocks[Math.min(finish, 5)].at
  const pad: Vec = [from[0] + (lane(id) ? sign : -sign) * 5.24, from[1] + 2.64, from[2] - 2.9]
  const gap = target[1] - pad[1]
  const flight = (10.8 + Math.sqrt(Math.max(0.5, 10.8 ** 2 - 48 * gap))) / 24
  if (
    flight > 0.7 &&
    Math.hypot(pad[0] - target[0], pad[2] - target[2]) < 28 &&
    blocks.every((b) => Math.hypot(b.at[0] - pad[0], b.at[2] - pad[2]) > 4.63)
  ) {
    blocks.push(
      block(...pad, 4.1, 4.1, 'boost', {
        force: [(target[0] - pad[0]) / flight, (target[2] - pad[2]) / flight],
      }),
    )
  }
  const par = Math.round((length / (6.15 + sector * 0.45) + finish * 0.55) * 10) / 10
  const hint =
    condition === 'chain'
      ? 'Collect every diamond, then reach the ring.'
      : condition === 'cargo'
        ? 'Carry the marked package to the ring.'
        : condition === 'switch'
          ? 'Land on the orange switch to power the ring.'
          : condition === 'speed'
            ? 'Reach the ring in ' + par.toFixed(1) + ' seconds.'
            : pattern.includes('@')
              ? 'Use the high anchors or take a running leap.'
              : pattern.includes('p')
                ? 'Watch for fading platforms. Jump on the pulse.'
                : pattern.includes('!')
                  ? 'Jump the spinning hazard bars.'
                  : pattern.includes('g')
                    ? 'Blue rings reduce gravity. Hold jump to rise.'
                    : pattern.includes('=')
                      ? 'Ride the conveyors into your next jump.'
                      : 'Cross the skyway and reach the ring.'
  const pay = Math.round(
    payouts[sector] * (1 + 0.21 * tier) * (dynamic && id < DAILY ? 1 + (id - ENDLESS) * 0.3 : 1),
  )
  const r: Route = {
    id,
    name: label(id),
    sector,
    resource: currencies[sector][tier],
    pay,
    blocks,
    finish,
    anchors,
    pickups,
    brief: hint,
    par,
    condition,
  }
  hollow(r)
  cache.set(id, r)
  return r
}
export function pickupPosition(r: Route, tiles: ArrayLike<number>, index: number): Vec {
  const p = r.pickups[index]
  const j = r.blocks.findIndex((b) => b.at[0] === p[0] && b.at[2] === p[2])
  if (j < 0 || !r.blocks[j].drift) return p
  return [tiles[12 * j], tiles[12 * j + 1] + 0.8, tiles[12 * j + 2]]
}

// Shared with the Blood controller. Ordinary rectangular decks use 0.
// Round pads use 1 or 3 (launch). The terrain stream adds islands as 6.
const surface: Partial<Record<Kind, number>> = { field: 1, secret: 1, belt: 2, boost: 3, rail: 4, wall: 5 }
export const roundPad = (kind: Kind) => surface[kind] === 1 || surface[kind] === 3

export function fillTiles(r: Route, tiles: View, t: number, switched: boolean, offset?: Vec) {
  const start = t === 0
  for (let j = 0; j < r.blocks.length; j++) {
    const b = r.blocks[j],
      i = j * 12
    const wave = b.drift ? Math.sin((Math.PI * 2 * t) / (b.period || 4)) : 0
    for (let k = 0; k < 3; k++) {
      const n = b.at[k] + (offset?.[k] || 0) + wave * (b.drift?.[k] || 0)
      tiles[i + 5 + k] = start ? 0 : n - tiles[i + k]
      tiles[i + k] = n
    }
    tiles[i + 3] = b.size[0] / 2
    tiles[i + 4] = b.size[1] / 2
    tiles[i + 8] = surface[b.kind] ?? 0
    tiles[i + 9] = b.force?.[0] ?? 0
    tiles[i + 10] = b.force?.[1] ?? 0
    tiles[i + 11] = b.kind === 'phase' && Math.cos(t * 2.1 + j) < -0.52 && !switched ? 0 : 1
  }
}
