import { Core, log, quantity, ZERO } from '../../engine/core'
import { type Progress } from '../state'
import { eligibleOffline } from '../modes'
import { globalRating } from '../infrastructure'
import { rank, skills, lockReason, skillCost } from '../economy/upgrades'
import { compute } from '../automation/network'
import { getRoute } from '../../worlds/routes'
import { relic } from '../../worlds/hollows'
import { activeLines, medals } from '../progression'
export interface OfflineReport {
  elapsed: number
  paid: number
  amounts: number[]
  active: number
  available: string[]
  orders: number[]
  awards: string[]
}
export function duration(secs: number) {
  const s = Math.floor(secs),
    hours = Math.floor(s / 3600),
    minutes = Math.floor(s / 60) % 60
  return (hours ? hours + 'h ' : '') + (minutes ? minutes + 'm ' : '') + (hours ? '' : (s % 60) + 's')
}
export function offlineLimit(c: Core, s: Progress) {
  if (!eligibleOffline(s)) return 0
  return c.away(1e15, rank(s, 'afterhours'), globalRating(s, 'storage') + 2 * relic(s, 11))
}
function affordable(c: Core, s: Progress) {
  return skills
    .filter((k) => !lockReason(s, k) && s.balances[k.resource] >= skillCost(c, s, k))
    .map((k) => k.name)
}
export function catchUp(c: Core, s: Progress, now = Date.now()): OfflineReport | undefined {
  const elapsed = Math.max(0, (now - s.saved) / 1000)
  const paid = Math.min(offlineLimit(c, s), elapsed)
  s.saved = Math.max(now, s.saved)
  const active = activeLines(s)
  if (!paid || !active) return
  const prev = affordable(c, s),
    amounts = Array(5).fill(ZERO)
  const orders: number[] = []
  const before = s.earned.slice()
  let remaining = paid
  const conditional = Object.values(s.lines).filter((l) => l.threshold > 0 && l.share > 0 && l.to >= 0)
  // Recalculate only when an output threshold is crossed. The number of
  // integrations is bounded by the number of transfer rules plus one.
  for (let i = 0; remaining > 1e-9 && i <= conditional.length; i++) {
    let dt = remaining
    for (const l of conditional) {
      const t = getRoute(l.to).resource
      if (s.rates[t] < ZERO / 2 || s.balances[t] >= log(l.threshold)) continue
      const delay = c.subtract(log(l.threshold), s.balances[t]) - s.rates[t]
      if (delay < log(dt)) dt = Math.min(dt, Math.max(1, Math.ceil(quantity(delay) - 1e-8)))
    }
    c.accrue(amounts, s.rates, dt)
    c.accrue(s.balances, s.rates, dt)
    c.accrue(s.earned, s.rates, dt)
    remaining -= dt
    if (conditional.length) s.rates = compute(c, s).rates
  }
  s.peak = Math.max(s.peak, s.earned[0])
  for (let i = 0; i < 4; i++)
    if (Math.floor(s.earned[i] / 3) > Math.max(0, Math.floor(before[i] / 3))) orders.push(i)
  const awards = medals(s).map((a) => a.name)
  const available = affordable(c, s).filter((x) => !prev.includes(x))
  return { elapsed, paid, amounts, active, available, orders, awards }
}
