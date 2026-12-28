import { Core, log, type View } from '../../engine/core'
import { relic } from '../../worlds/hollows'
import { level, type Progress } from '../state'
export type Branch = 'Mobility' | 'Production' | 'Automation' | 'Infrastructure' | 'Discovery' | 'Prestige'
export const branches: Branch[] = [
  'Mobility',
  'Production',
  'Automation',
  'Infrastructure',
  'Discovery',
  'Prestige',
]
export interface Skill {
  id: string
  name: string
  branch: Branch
  icon: string
  effect: string
  max: number
  resource: number
  base: number
  scale: number
  requires?: string
  world: number
}
export const skills: Skill[] = []
function add(
  branch: Branch,
  id: string,
  name: string,
  icon: string,
  effect: string,
  base: number,
  max = 1,
  scale = 2,
  resource = 0,
  world = 0,
  requires?: string,
) {
  skills.push({ branch, id, name, icon, effect, base, max, scale, resource, world, requires })
}
add(
  'Mobility',
  'double',
  'Double jump',
  'chevrons-up',
  'Jump again in midair. Reach the high launch pad on the left.',
  24,
)
add('Mobility', 'sprint', 'Sprint', 'footprints', 'Hold Shift to run 32% faster.', 14)
add(
  'Mobility',
  'spring',
  'Spring heels',
  'arrow-big-up',
  'Increase takeoff speed by 4% per rank.',
  38,
  5,
  2.1,
)
add('Mobility', 'stride', 'Long stride', 'wind', 'Increase running speed by 5% per rank.', 48, 8, 1.9)
add(
  'Mobility',
  'dash',
  'Air dash',
  'fast-forward',
  'Press E to burst forward, even in midair.',
  85,
  1,
  2,
  0,
  0,
  'double',
)
add('Production', 'yield', 'Bright coils', 'zap', 'Multiply every delivery by 1.5 per rank.', 28, 32, 2.25)
add(
  'Production',
  'harvest',
  'Hand tuning',
  'hand-coins',
  'Multiply manual rewards by 1.7 per rank.',
  34,
  24,
  2,
)
add(
  'Automation',
  'drive',
  'Fast rotors',
  'gauge',
  'Increase courier travel speed by 15% per rank.',
  42,
  18,
  2.25,
)
add(
  'Automation',
  'cargo',
  'Cargo rack',
  'package-plus',
  'Multiply courier payload by 1.35 per rank.',
  79,
  24,
  2.07,
)
add(
  'Automation',
  'memory',
  'Route memory',
  'memory-stick',
  'Teach runners to reproduce air dashes and advanced moves.',
  115,
)
// Movement nodes tune the values consumed directly by relay_step.
function motor(
  id: string,
  name: string,
  icon: string,
  effect: string,
  cost: number,
  count = 1,
  world = 0,
  parent?: string,
  currency = 1,
) {
  add('Mobility', id, name, icon, effect, cost, count, 1.94, currency, world, parent)
}
motor('response', 'Quick start', 'gauge', 'Ground acceleration increases by 8 m/s².', 47, 6, 0, undefined, 0)
motor('air', 'Air rudder', 'wind', 'Gain 3.8 m/s² of steering in the air.', 53, 8, 0, undefined, 0)
motor(
  'ledge',
  'Ledge catch',
  'hand-coins',
  'Pull up when you miss an edge by 0.53 m.',
  67,
  1,
  0,
  undefined,
  0,
)
motor('grace', 'Late launch', 'clock-3', 'Jump up to 30 ms later after stepping off an edge.', 14, 4)
motor('buffer', 'Eager boots', 'timer', 'Store an early jump for 25 ms longer.', 23, 4)
motor('reach', 'Broad jump', 'move-3d', 'Gain 5% forward speed on a running takeoff.', 33, 5)
motor('slide', 'Knee slide', 'chevrons-down', 'Press Q on the ground to slide at 148% speed.', 47)
motor('pound', 'Pile driver', 'arrow-down-to-line', 'Press Q in the air to slam down at 26 m/s.', 68)
motor('thruster', 'Vector nozzle', 'rocket', 'Gain 1.5 m/s of dash speed.', 31, 5, 0, 'dash')
motor('jet', 'Afterburner', 'flame', 'Extend every dash by 20 ms.', 43, 4, 0, 'dash')
motor('coast', 'Flywheel', 'disc-3', 'Keep 8 percentage points more speed in the air.', 99, 9, 1)
motor('mantle', 'High mantle', 'hand-coins', 'Catch ledges another 0.42 m above you.', 145, 1, 1, 'ledge', 2)
motor(
  'rail',
  'Rail grind',
  'route',
  'Snap to rail centres and gain 6 m/s along them.',
  119,
  1,
  1,
  undefined,
  2,
)
motor(
  'rebound',
  'Pad amplifier',
  'arrow-big-up',
  'Launch pads add 2.5% more vertical velocity.',
  63,
  6,
  1,
  undefined,
  2,
)
motor('reserve', 'Dash cells', 'zap', 'Add one dash before landing.', 212, 3, 1, 'dash')
motor(
  'brakes',
  'Magnetic soles',
  'target',
  'Stop 25% faster when you release the controls.',
  102,
  4,
  1,
  undefined,
  2,
)
motor(
  'wall',
  'Wall jump',
  'arrow-up-right',
  'Jump away from a vertical stripe panel.',
  285,
  1,
  2,
  undefined,
  0,
)
motor(
  'runwall',
  'Wall run',
  'footprints',
  'Hold a direction near a wall to slow your fall.',
  302,
  1,
  2,
  'wall',
)
motor('hook', 'Grappling hook', 'cable', 'Press F near a marked anchor within 16 m.', 405, 1, 2)
motor('cable', 'Spare cable', 'cable', 'Increase grapple range by 3 m.', 321, 5, 2, 'hook')
motor('winch', 'Power winch', 'gauge', 'Pull toward an anchor 2 m/s faster.', 350, 5, 2, 'hook')
motor(
  'transfer',
  'Grapple transfer',
  'workflow',
  'Reduce grapple recovery by 0.7 seconds.',
  921,
  2,
  2,
  'hook',
)
motor('triple', 'Triple jump', 'chevrons-up', 'Jump one more time before landing.', 850, 1, 2, 'double')
motor('feather', 'Cloud ballast', 'cloud', 'Reduce gravity by 0.65 m/s².', 1600, 6, 3, undefined, 3)
motor('glide', 'Airfoil', 'wind', 'Hold jump while falling to glide at 3.6 m/s.', 1520, 1, 3)
motor('loft', 'Wing tips', 'wind', 'Descend 0.3 m/s slower while gliding.', 2310, 7, 3, 'glide')
motor('launch', 'Personal launcher', 'rocket', 'Press L to fire upward at 18 m/s.', 5600, 1, 4, undefined, 2)
motor('blink', 'Blink', 'sparkles', 'Press T to zip 8 m along your heading.', 11300, 1, 4, undefined, 3)
motor('warp', 'Fold space', 'orbit', 'Add 4 m to each blink.', 22600, 4, 4, 'blink', 3)
motor('cooldown', 'Slip rings', 'refresh-cw', 'Reduce blink cooldown by 0.25 seconds.', 19600, 6, 4, 'blink')
motor(
  'reverse',
  'Gravity reversal',
  'orbit',
  'Press G for 0.82 seconds of inverted gravity.',
  81000,
  1,
  5,
  undefined,
  2,
)
motor(
  'flight',
  'Powered flight',
  'rocket',
  'Hold V to fly for 3 seconds on 1 Energy/s.',
  142000,
  1,
  5,
  undefined,
  3,
)
motor('tank', 'Fuel cell', 'zap', 'Extend powered flight by 1.75 seconds.', 164000, 9, 5, 'flight', 2)
motor('soar', 'Vertical jets', 'arrow-up', 'Increase flight climb by 2 m/s.', 220000, 4, 5, 'flight')
motor(
  'vault',
  'Air spring',
  'chevrons-up',
  'Add a midair jump for extended crossings.',
  640000,
  4,
  6,
  'triple',
  3,
)
motor(
  'rush',
  'Chrono drive',
  'fast-forward',
  'Increase sprint speed by 20% of base speed.',
  1360000,
  8,
  6,
  'sprint',
)
motor('aero', 'Vacuum rudder', 'wind', 'Add 12 m/s² of aerial steering.', 2600000, 6, 6, 'air', 2)
motor('wormhole', 'Gateway', 'orbit', 'Add 18 m of phase travel to Blink.', 3700000, 4, 7, 'blink', 3)
motor(
  'inertia',
  'Orbit lock',
  'disc-3',
  'Recharge a dash every 0.9 s in midair.',
  5300000,
  1,
  7,
  'reserve',
  3,
)
motor(
  'battery',
  'Sun engine',
  'sun',
  'Recover two seconds of flight on every pickup.',
  9500000,
  1,
  7,
  'flight',
  3,
)
add(
  'Production',
  'capacitor',
  'Relay bank',
  'circuit-board',
  'Multiply all Energy output by 2.',
  141,
  28,
  3.1,
  0,
  0,
  'yield',
)
add('Production', 'forge', 'Foundry press', 'factory', 'Multiply Matter output by 1.85.', 178, 26, 2.94, 2, 1)
add('Production', 'flux', 'Ion chamber', 'waves', 'Multiply Flux output by 1.85.', 109, 26, 2.8, 1, 0)
add('Production', 'chord', 'Harmonic stack', 'orbit', 'Multiply Resonance output by 2.', 714, 24, 3.1, 3, 3)
add(
  'Production',
  'overflow',
  'High pressure',
  'gauge',
  'Multiply automated production by 4 per rank.',
  1e6,
  500,
  5.75,
  0,
  2,
  'capacitor',
)
add(
  'Production',
  'scatter',
  'Perfect catch',
  'gem',
  'Each diamond adds 3% of base pay to a manual run.',
  90,
  10,
  1.87,
  1,
)
add(
  'Production',
  'critical',
  'Lucky parcel',
  'star',
  'Double every 10th run. Each rank cuts the interval by one.',
  174,
  8,
  2.2,
  0,
)
add(
  'Production',
  'sync',
  'Phase lock',
  'radio-tower',
  'Add 10% production per synchronized line, up to eight lines.',
  2200,
  8,
  2.17,
  3,
  3,
)
add('Automation', 'hangar', 'Courier hangar', 'boxes', 'Add 24 courier bays per rank.', 103, 32, 1.52)
add(
  'Automation',
  'warehouse',
  'District depot',
  'factory',
  'Add 1,000 fleet slots per rank.',
  12500,
  25,
  1.74,
  2,
  2,
  'hangar',
)
add('Automation', 'bulk', 'Flatpack kits', 'package-plus', 'Reduce deployment prices by 12%.', 141, 12, 2.3)
add(
  'Automation',
  'recall',
  'Express return',
  'undo-2',
  'Return capsules arrive 0.12 s sooner.',
  242,
  9,
  1.95,
  1,
)
add(
  'Automation',
  'planner',
  'Route compiler',
  'waypoints',
  'Reduce the cost of waypoint acceleration by 10%.',
  530,
  6,
  1.85,
  2,
  1,
)
add(
  'Automation',
  'combo',
  'Team spirit',
  'bot',
  'Gain 7% more throughput per different model on a route.',
  1290,
  8,
  2.15,
  1,
  2,
)
add(
  'Automation',
  'afterhours',
  'Night shift',
  'clock-3',
  'Extend offline production by 2 hours.',
  300,
  8,
  2.21,
)
add('Infrastructure', 'stock', 'Material stock', 'box', 'Lower building cost by 10%.', 180, 8, 2.7, 2, 1)
add(
  'Infrastructure',
  'permits',
  'Zoning',
  'construction',
  'Allow 2 additional builds per route.',
  88,
  9,
  1.94,
  2,
  1,
)
add(
  'Infrastructure',
  'festoon',
  'Active conduits',
  'cable',
  'Add 6% to route output per structure.',
  365,
  8,
  2.09,
  2,
  1,
)
add(
  'Infrastructure',
  'extensions',
  'Long spans',
  'move-3d',
  'Extend new bridges and belts by 1.25 m.',
  265,
  4,
  2.5,
  2,
  1,
)
add(
  'Infrastructure',
  'farbuild',
  'Remote console',
  'monitor',
  'Build on any surveyed station in this route.',
  430,
  1,
  1,
  2,
  1,
)
add('Discovery', 'magnet', 'Crystal lens', 'scan', 'Increase pickup reach by 0.3 m.', 70, 6, 1.8)
add('Discovery', 'finder', 'Cache sensor', 'radar', 'Mark the hidden cache in each region.', 133, 1)
add('Discovery', 'relic', 'Blue archive', 'gem', 'Double hidden cache rewards.', 79, 8, 2.5, 1)
add('Discovery', 'survey', 'Survey beacon', 'map', 'Open an extra adjacent route with each clear.', 170, 1)
add(
  'Discovery',
  'permit',
  'Gate key',
  'lock-open',
  'Reduce sector restoration costs by 21%.',
  275,
  5,
  2.15,
  1,
)
add(
  'Discovery',
  'spectrum',
  'Spectrum splitter',
  'sparkles',
  'Convert 5% of other output into extra Energy.',
  154,
  5,
  1.96,
  1,
)
add('Prestige', 'legacy', 'Eternal circuit', 'infinite', 'Multiply all future output by 2.', 1, 24, 1.4, 4)
add(
  'Prestige',
  'boots',
  'Travel light',
  'footprints',
  'Keep Sprint and Double jump through Ascension.',
  1,
  1,
  1,
  4,
)
add(
  'Prestige',
  'headstart',
  'Seed capital',
  'zap',
  'Start with 180 Energy, multiplied by 5 each rank.',
  1,
  6,
  1.51,
  4,
)
add(
  'Prestige',
  'archive',
  'Courier archive',
  'bot',
  'Keep Sunrise Steps and two Runners per rank.',
  2,
  5,
  1.55,
  4,
)
add(
  'Prestige',
  'express',
  'Priority mail',
  'flag',
  'Reduce required clears for each district by one.',
  3,
  2,
  2,
  4,
)
add('Prestige', 'prism', 'Prismatic core', 'gem', 'Gain one extra Core on every Ascension.', 4, 8, 1.6, 4)

export function unlockedWorlds(s: Progress) {
  if (['Sandbox', 'Custom', 'Endless', 'Daily Network'].includes(s.mode) || s.opened.includes(79)) return 8
  let n = 1
  for (let j = 1; j < 8; j++) if (s.opened.includes(j * 10)) n = j + 1
  return n
}
export function rank(s: Progress, id: string) {
  if (s.mode === 'Sandbox') {
    const k = skills.find((k) => k.id === id)
    if (k?.branch === 'Mobility')
      return (
        s.skills[id] ?? (k.max === 1 ? k.max : Math.min(k.max, ['reserve', 'tank'].includes(k.id) ? 4 : 1))
      )
  }
  return level(s, id)
}
export function skillCost(c: Core, s: Progress, k: Skill) {
  return c.price(k.base, k.scale, rank(s, k.id))
}
export function lockReason(s: Progress, k: Skill): string {
  if (rank(s, k.id) >= k.max) return 'Max rank'
  if (k.branch === 'Prestige' && s.mode !== 'Sandbox' && s.history.length === 0) return 'Ascend to unlock'
  if (unlockedWorlds(s) <= k.world) return 'Reach sector ' + (k.world + 1)
  if (k.requires && !rank(s, k.requires)) return 'Requires ' + skills.find((a) => a.id === k.requires)?.name
  return ''
}
export function buy(c: Core, s: Progress, id: string) {
  const k = skills.find((k) => k.id === id)
  if (!k || lockReason(s, k)) return false
  const cost = skillCost(c, s, k)
  if (s.mode !== 'Sandbox') {
    if (s.balances[k.resource] + 1e-10 < cost) return false
    s.balances[k.resource] = c.subtract(s.balances[k.resource], cost)
  }
  s.skills[id] = rank(s, id) + 1
  return true
}
export function boost(s: Progress, manual = false) {
  return (
    (manual ? relic(s, 13) * log(1.4) : relic(s, 14) * log(1.6)) +
    s.orbits * log(20) +
    rank(s, 'yield') * log(1.5) +
    s.history.length * log(3) +
    level(s, 'legacy') * log(2) +
    (manual ? rank(s, 'harvest') * log(1.7) : rank(s, 'cargo') * log(1.35) + rank(s, 'overflow') * log(4))
  )
}
export function specific(s: Progress, resource: number) {
  return (
    (resource === 2 ? relic(s, 6) * log(1.4) : 0) +
    rank(s, ['capacitor', 'flux', 'forge', 'chord'][resource]) *
      log(resource === 0 || resource === 3 ? 2 : 1.85)
  )
}
export function configure(s: Progress, c: View, speedCap = 0) {
  const n = (id: string) => rank(s, id)
  c[8] = 7.2 * (1 + n('stride') * 0.05 + relic(s, 5) * 0.02)
  c[9] = 10.3 * (1 + n('spring') * 0.04) + relic(s, 2) * 0.14
  c[10] = 57 + n('response') * 8
  c[11] = 22 + n('air') * 3.8 + n('aero') * 12
  c[12] = n('double') + n('triple') + n('vault')
  c[13] = n('dash') * (s.observatories.includes(0) ? 2 : 1) + n('reserve')
  c[14] = 21 + relic(s, 9) * 0.9 + 1.5 * n('thruster')
  c[15] = n('glide') ? 3.6 - n('loft') * 0.3 - relic(s, 8) * 0.13 : 0
  c[16] = 24 - n('feather') * 0.65
  c[17] = Math.min(0.98, 0.15 + 0.08 * n('coast') + 0.04 * relic(s, 0))
  c[18] = n('ledge') * 0.53 + n('mantle') * 0.42
  c[19] = n('wall') + n('runwall')
  c[20] = speedCap
  c[21] = 1 + 0.025 * n('rebound')
  c[22] = n('flight') * (3 + 1.1 * relic(s, 10)) + n('tank') * 1.75
  c[26] = n('hook') * (16 + 1.6 * relic(s, 4)) + n('cable') * 3
  c[27] = 1 + n('sprint') * 0.32 + n('rush') * 0.2
  c[29] = n('blink') * 8 + n('warp') * 4 + n('wormhole') * 18
  c[31] = 2.5 - n('cooldown') * 0.25
  c[32] = n('reverse') * 0.82
  c[33] = n('slide')
  c[34] = n('pound')
  c[35] = 0.18 + n('jet') * 0.02
  c[36] = 19 + n('winch') * 2
  c[37] = 1.5 - n('transfer') * 0.7
  c[39] = n('launch') * 18
  c[40] = 7 + n('soar') * 2
  c[41] = n('grace') * 0.03
  c[42] = n('buffer') * 0.025
  c[43] = n('reach') * 0.05
  c[44] = n('brakes') * 0.25
  c[45] = n('inertia')
  c[46] = n('rail')
}
