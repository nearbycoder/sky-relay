import { type Core, format, type Notation } from '../../engine/core'
import { rank, type Skill, configure, boost } from './upgrades'
import { type Progress, resources } from '../state'
import { compute, capacity, deployCost } from '../automation/network'
import { buildLimit, quote } from '../infrastructure'
import { offlineLimit, duration } from '../saves/offline'
import { relic } from '../../worlds/hollows'

const short = (n: number) => String(+n.toFixed(2))
const stats: Record<string, [number, string]> = {
  stride: [8, 'm/s'],
  response: [10, 'm/s²'],
  air: [11, 'm/s²'],
  aero: [11, 'm/s²'],
  double: [12, 'air jumps'],
  triple: [12, 'air jumps'],
  vault: [12, 'air jumps'],
  dash: [13, 'dashes'],
  reserve: [13, 'dashes'],
  thruster: [14, 'm/s'],
  loft: [15, 'm/s'],
  feather: [16, 'm/s²'],
  coast: [17, 'carry'],
  ledge: [18, 'm'],
  mantle: [18, 'm'],
  rebound: [21, '× lift'],
  flight: [22, 's'],
  tank: [22, 's'],
  hook: [26, 'm'],
  cable: [26, 'm'],
  blink: [29, 'm'],
  warp: [29, 'm'],
  wormhole: [29, 'm'],
  cooldown: [31, 's'],
  reverse: [32, 's'],
  jet: [35, 's'],
  winch: [36, 'm/s'],
  transfer: [37, 's'],
  launch: [39, 'm/s'],
  soar: [40, 'm/s'],
  grace: [41, 's extra'],
  buffer: [42, 's extra'],
  reach: [43, 'boost'],
}
export function preview(c: Core, s: Progress, k: Skill, n: Notation) {
  const a = rank(s, k.id),
    b = a + 1
  if (a >= k.max) return 'Max rank'
  const next: Progress = { ...s, skills: { ...s.skills, [k.id]: b } }
  const pair = (from: number, to: number, unit: string) =>
    short(from) + ' → ' + short(to) + (unit ? ' ' + unit : '')
  if (k.branch === 'Mobility') {
    const v = new Float64Array(48),
      w = new Float64Array(48)
    configure(s, v)
    configure(next, w)
    if (k.id === 'sprint' || k.id === 'rush') return pair(v[8] * v[27], w[8] * w[27], 'm/s')
    if (k.id === 'spring') return pair(v[9] ** 2 / (2 * v[16]), w[9] ** 2 / (2 * w[16]), 'm high')
    if (k.id === 'brakes') return pair((1.3 + v[44]) * v[10], (1.3 + w[44]) * w[10], 'm/s²')
    if (stats[k.id]) {
      const [index, unit] = stats[k.id]
      return pair(v[index], w[index], unit)
    }
    return 'New ability'
  }
  if (
    [
      'yield',
      'cargo',
      'drive',
      'recall',
      'capacitor',
      'forge',
      'flux',
      'chord',
      'overflow',
      'combo',
      'sync',
      'planner',
      'festoon',
      'spectrum',
      'legacy',
    ].includes(k.id)
  ) {
    const after = compute(c, next)
    const index = s.rates.findIndex((rate, i) => after.rates[i] > rate + 1e-8)
    if (index >= 0)
      return (
        format(s.rates[index], n, 1) +
        ' → ' +
        format(after.rates[index], n, 1) +
        ' ' +
        resources[index] +
        '/s'
      )
  }
  switch (k.id) {
    case 'hangar':
    case 'warehouse':
      return pair(capacity(s), capacity(next), 'slots')
    case 'permits':
      return pair(buildLimit(s), buildLimit(next), 'sites')
    case 'harvest':
    case 'yield':
      return format(boost(s, true), n) + '× → ' + format(boost(next, true), n) + '× hand'
    case 'afterhours':
      return duration(offlineLimit(c, s)) + ' → ' + duration(offlineLimit(c, next))
    case 'scatter':
      return pair(12 + a * 3, 12 + b * 3, '% per gem')
    case 'critical':
      return a ? pair(11 - a, 11 - b, 'runs') : 'Every 10th run'
    case 'stock':
      return format(quote(s, 'bridge'), n) + ' → ' + format(quote(next, 'bridge'), n) + ' Energy'
    case 'bulk':
      return format(deployCost(s, 0), n) + ' → ' + format(deployCost(next, 0), n) + ' Energy'
    case 'magnet':
      return pair(1.53 + a * 0.3 + relic(s, 1) * 0.32, 1.53 + b * 0.3 + relic(s, 1) * 0.32, 'm')
    case 'permit':
      return pair(100 * 0.79 ** a, 100 * 0.79 ** b, '% cost')
    case 'relic':
      return pair(2 ** a, 2 ** b, '× Flux')
    case 'headstart':
      return pair(a ? 180 * 5 ** (a - 1) : 0, 180 * 5 ** a, 'Energy')
    case 'prism':
      return pair(a, b, 'extra Cores')
    case 'archive':
      return pair(a * 2, b * 2, 'Runners')
    case 'extensions':
      return pair(a * 1.25, b * 1.25, 'm extra')
  }
  return k.max === 1 ? 'New feature' : 'Rank ' + a + ' → ' + b
}
