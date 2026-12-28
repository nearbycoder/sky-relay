import { addObservatory } from './observatories'
import type { Progress } from '../game/state'
import { type Vec } from '../engine/core'
import type { Platform, Route } from './routes'

export const relics = [
  ['Windthread', 'wind', 'Keep an extra 4% of momentum in the air.'],
  ['Sun catcher', 'gem', 'Reach for crystals another 0.32 m away.'],
  ['Copper wing', 'chevrons-up', 'Gain 0.14 m/s of jump velocity.'],
  ['Spare bay', 'bot', 'Make room for 12 more couriers.'],
  ['Silk line', 'cable', 'Extend the grappling hook by 1.6 m.'],
  ['Tree runner', 'footprints', 'Gain 2% base running speed.'],
  ['Kiln heart', 'factory', 'Multiply Matter yield by 1.4.'],
  ['Heart beat', 'orbit', 'Gain 12% more from synchronized lines.'],
  ['Paper sail', 'cloud', 'Glide 0.13 m/s slower.'],
  ['Jet stamp', 'rocket', 'Dash 0.9 m/s faster.'],
  ['Gravity spool', 'orbit', 'Add 1.1 seconds to each flight tank.'],
  ['Deep pocket', 'boxes', 'Store another hour of offline work.'],
  ['Brass key', 'clock-3', 'Cut courier return time by 6%.'],
  ['Pocket sun', 'sun', 'Multiply hand deliveries by 1.4.'],
  ['Starlight', 'sparkles', 'Multiply all automated deliveries by 1.6.'],
  ['First memory', 'infinite', 'Gain an extra Core each Ascension.'],
] as const
export const groves = [
  'Spillway',
  'Glassworks',
  'Root cellar',
  'Coolant ducts',
  'Cloud cove',
  'Mirror vault',
  'Pendulum',
  'Starlit garden',
]
export const artifactId = (id: number) => (id >= 80 ? 14 + (id % 2) : Math.floor(id / 10) * 2 + (id % 2))
export function relic(s: Progress, type: number) {
  let n = 0
  for (const k of s.discoveries) if (artifactId(k) === type) n++
  return Math.min(5, n)
}
// Each side trail starts at a minor cache, snakes behind a screen of rock,
// then opens into a sheltered workshop with a launch path back to the relay.
export function hollow(r: Route) {
  const b = r.blocks.find((b) => b.kind === 'secret')
  if (!b || r.id >= 80) return r
  const [x, y, z] = b.at,
    sign = x > 0 ? 1 : -1
  const dx = r.id === 0 ? 4.46 : 5.26
  const dir = r.id % 3 === 1 ? 1 : -1
  const motif = r.id % 4
  const landing = (at: Vec, size: number, tag: string, more: Partial<Platform> = {}) => {
    r.blocks.push({ at, size: [size, size], kind: 'deck', tag, ...more })
  }
  landing(
    [x + sign * dx, y + 0.46, z + dir * 2.22],
    3.73,
    'trail',
    motif === 1 ? { kind: 'lift', drift: [0, 1.15, 0], period: 3.7 } : motif === 2 ? { kind: 'phase' } : {},
  )
  if (motif === 3) {
    landing([x + sign * (dx + 3.67), y + 2.2, z - dir * 1.41], 3.2, 'trail')
    r.anchors.push([x + sign * dx, y + 6.3, z - dir * 1.23])
  }
  const pos: Vec = [
    x + sign * (dx + 4.5),
    y + (motif === 3 ? 4.12 : 0.93),
    z + dir * (motif === 3 ? -6.62 : 6.3),
  ]
  landing(pos, 6.07, 'hollow')
  const index = Math.min(r.finish - 1, Math.ceil(r.finish * 0.66))
  const target = r.blocks[index].at
  const exit: Vec = [pos[0] - sign * 3.76, pos[1] + 0.29, pos[2] + dir * 1.78]
  const flight = (10.8 + Math.sqrt(Math.max(0.25, 10.8 ** 2 - 48 * (target[1] - exit[1])))) / 24
  const vx = (target[0] - exit[0]) / flight,
    vz = (target[2] - exit[2]) / flight
  if (Math.hypot(vx, vz) < 35 && Math.hypot(exit[0] - (x + sign * dx), exit[2] - (z + dir * 2.22)) > 3.9)
    landing(exit, 2.44, 'return', { kind: 'boost', target: index, force: [vx, vz] })
  addObservatory(r, pos, sign, motif === 3 ? -dir : dir)
  return r
}
