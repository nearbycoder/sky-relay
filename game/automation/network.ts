import { Core, log, ZERO } from '../../engine/core'
import { type Progress, type Line, population } from '../state'
import { rating, capacity } from '../infrastructure'
import { schedule } from './editor'
import { boost, rank, unlockedWorlds, specific } from '../economy/upgrades'
import { relic } from '../../worlds/hollows'
import { getRoute } from '../../worlds/routes'
export { capacity }
export const couriers = [
  {
    id: 'runner',
    name: 'Runner',
    tag: 'Quick ground routes',
    hint: 'Darts along short paths. Earns 25% extra on quick runs.',
    speed: 1.06,
    carry: 1,
    cost: 18,
    sector: 0,
    mask: 1,
    color: '#ffc536',
  },
  {
    id: 'climber',
    name: 'Climber',
    tag: 'Vertical routes',
    hint: 'Magnetic claws earn 80% extra above six metres.',
    speed: 0.96,
    carry: 1.3,
    cost: 110,
    sector: 0,
    mask: 9,
    color: '#29e8be',
  },
  {
    id: 'jumper',
    name: 'Jumper',
    tag: 'Launch pads',
    hint: 'Twin rockets double its load on a launch route.',
    speed: 1.2,
    carry: 1.3,
    cost: 260,
    sector: 1,
    mask: 143,
    color: '#ff7945',
  },
  {
    id: 'glider',
    name: 'Glider',
    tag: 'Open air',
    hint: 'Swept wings increase payload over the long crossings.',
    speed: 1.35,
    carry: 1.5,
    cost: 1200,
    sector: 2,
    mask: 543,
    color: '#61beff',
  },
  {
    id: 'hauler',
    name: 'Hauler',
    tag: 'Bulk transfer',
    hint: 'Carries four loads at a time. Built for Matter.',
    speed: 0.68,
    carry: 4,
    cost: 4800,
    sector: 3,
    mask: 31,
    color: '#ff9a50',
  },
  {
    id: 'synchronizer',
    name: 'Synchronizer',
    tag: 'Resonance',
    hint: 'Conducts the whole line. Each one improves its combined yield.',
    speed: 1.1,
    carry: 2.1,
    cost: 12000,
    sector: 3,
    mask: 1023,
    color: '#a895ff',
  },
  {
    id: 'architect',
    name: 'Architect',
    tag: 'Infrastructure',
    hint: 'Every machine on the route adds 25% carrying capacity.',
    speed: 0.93,
    carry: 3.6,
    cost: 198000,
    sector: 5,
    mask: 1023,
    color: '#fc8197',
  },
  {
    id: 'quantum',
    name: 'Quantum',
    tag: 'Instant return',
    hint: 'Ignores travel restrictions and folds the return trip into a blink.',
    speed: 2.02,
    carry: 6,
    cost: 2.6e6,
    sector: 6,
    mask: 1023,
    color: '#93f7ff',
  },
]
export function deployCost(s: Progress, type: number, count = 1) {
  const unit = couriers[type]
  const deployed = population(s)
  const curve = 1.14,
    discount = 0.88 ** rank(s, 'bulk')
  if (deployed >= 32) return log(unit.cost * curve ** 32 * count * discount)
  const scaled = Math.min(count, 32 - deployed)
  return log(
    unit.cost *
      discount *
      ((curve ** deployed * (curve ** scaled - 1)) / (curve - 1) + (count - scaled) * curve ** 32),
  )
}
export function allowed(s: Progress, line: Line, type: number) {
  const u = couriers[type]
  if (!u) return false
  if (s.mode === 'Sandbox') return true
  if (unlockedWorlds(s) <= u.sector) return false
  const permit = u.mask | (rank(s, 'memory') ? 1023 : 0)
  return (line.best.flags & ~permit) === 0
}
export function deploy(c: Core, s: Progress, id: number, type: number, count = 1) {
  const l = s.lines[id]
  if (
    !l ||
    !Number.isInteger(count) ||
    count <= 0 ||
    !allowed(s, l, type) ||
    population(s) + count > capacity(s)
  )
    return false
  const cost = deployCost(s, type, count)
  if (s.mode !== 'Sandbox' && s.balances[0] + 1e-10 < cost) return false
  if (s.mode !== 'Sandbox') s.balances[0] = c.subtract(s.balances[0], cost)
  l.fleet[type] += count
  return true
}
export function recallSeconds(s: Progress, type = 0) {
  const base = type === 7 ? 0.1 : 1.3 - rank(s, 'recall') * 0.12
  return base * 0.94 ** relic(s, 12) * (s.observatories.includes(6) ? 0.5 : 1)
}
export function performanceFor(c: Core, s: Progress, id: number, l: Line, type: number) {
  const u = couriers[type],
    r = getRoute(id)
  const pace = u.speed * (1 + rank(s, 'drive') * 0.15)
  const plan = schedule(s, l),
    wait = 0
  const recall = recallSeconds(s, type)
  const cycle = c.cycle(plan.seconds, pace, wait, recall)
  const conditional = [
    l.best.seconds < 6 ? 1.25 : 1,
    r.blocks[r.finish].at[1] >= 6 ? 1.8 : 1,
    l.best.shortcut ? 2 : 1,
    r.blocks.length >= 10 ? 1.8 : 1,
    r.resource === 2 ? 1.7 : 1,
    1,
    1 + (s.works[id]?.length || 0) * 0.25,
    1,
  ][type]
  const mix = l.fleet.filter((n) => n > 0).length
  const structures = (s.works[id]?.length || 0) * rank(s, 'festoon')
  const depth = id >= 1000 && id < 1e6 ? id - 1000 : 0
  const payload =
    depth * log(1.64) +
    log(r.pay * 0.34 * u.carry * conditional * plan.carry) +
    boost(s) +
    specific(s, r.resource) +
    log(
      1 +
        0.1 * Math.sqrt(l.fleet[5]) +
        rank(s, 'combo') * mix * 0.07 +
        structures * 0.06 +
        rating(s, id, 'pipe') * 0.18,
    ) +
    (s.variant === 1 && r.resource === 2 ? log(3) : s.variant === 2 && l.best.shortcut ? log(5) : 0)
  const rate = c.rate(l.fleet[type], payload, cycle, l.active && allowed(s, l, type) ? 1 : 0)
  return { rate, payload, cycle, recall, pace, wait, plan }
}
export function compute(c: Core, s: Progress) {
  const rates: number[] = Array(5).fill(ZERO),
    byLine: Record<number, number> = {},
    forwarded: Record<number, number> = {}
  let linked = 0
  const groups = Object.entries(s.lines)
  for (const [id, l] of groups) {
    if (
      l.active &&
      (s.observatories.includes(3) || l.best.seconds <= getRoute(+id).par) &&
      l.fleet.some((v, i) => v > 0 && allowed(s, l, i))
    )
      linked++
  }
  const synch = linked < 2 ? 0 : log(1 + 0.12 * relic(s, 7) + 0.1 * rank(s, 'sync') * Math.min(8, linked))
  for (const [key, l] of groups) {
    const id = +key,
      r = getRoute(id)
    let total = ZERO
    for (let type = 0; type < l.fleet.length; type++) {
      if (!l.fleet[type]) continue
      total = c.add(total, performanceFor(c, s, id, l, type).rate)
    }
    if (total <= ZERO / 2) {
      byLine[id] = ZERO
      continue
    }
    total += synch
    byLine[id] = total
    const dest = s.lines[l.to],
      type = dest ? getRoute(l.to).resource : -1
    const add = (i: number, frac: number) => {
      if (frac > 0) rates[i] = c.add(rates[i], total + log(frac))
    }
    if (r.resource !== 0) add(0, 0.05 * rank(s, 'spectrum'))
    add(0, 0.1 * rating(s, id, 'power'))
    add(2, 0.05 * rating(s, id, 'processor'))
    if (linked >= 2) add(3, 0.009 * Math.min(8, linked))
    let remain = 1
    if (dest && dest.active && l.share > 0 && (l.threshold === 0 || s.balances[type] < log(l.threshold))) {
      const fraction = l.share * 0.85
      add(type, fraction)
      forwarded[id] = total + log(fraction)
      remain -= l.share
    }
    if (l.priority >= 0 && l.priority <= 3 && l.priority !== r.resource) {
      add(l.priority, remain * 0.68)
    } else add(r.resource, remain)
  }
  return { rates, byLine, forwarded, linked }
}
