import { type Core } from '../../engine/core'
import { type Line, type Order, type Progress } from '../state'
import { getRoute } from '../../worlds/routes'
import { rank } from '../economy/upgrades'

// Route commands are attached to trace sample indices. Work from the original
// path each time so editing a command cannot introduce cumulative timing errors.
export function schedule(s: Progress, l: Line) {
  if (!l.orders.length) return { path: l.best.path, seconds: l.best.seconds, carry: 1 }
  const points = l.best.path
  const out: number[] = []
  const orders = [...l.orders].sort((a, b) => a.at - b.at)
  let cursor = 0,
    dt = 0,
    boost = 1,
    start = 0,
    carry = 1
  for (let j = 0; j < points.length; j += 5) {
    if (j > 0) dt += (points[j] - points[j - 5]) / boost
    out.push(dt, points[j + 1], points[j + 2], points[j + 3], points[j + 4])
    while (cursor < orders.length && orders[cursor].at === j / 5) {
      const order = orders[cursor++]
      const n = order.value
      if (order.command === 'Boost') {
        boost = 1 + n * 0.23
        carry *= 1 - n * (0.07 - 0.007 * rank(s, 'planner'))
        start = points[j]
      } else {
        const delay = order.command === 'Collect' ? 0.43 * n : order.command === 'Transfer' ? 0.24 * n : n
        dt += delay
        if (order.command === 'Collect') carry *= 1 + 0.145 * n
        if (order.command === 'Transfer' && l.to >= 0 && l.share > 0) carry *= 1 + 0.09 * n
        out.push(dt, points[j + 1], points[j + 2], points[j + 3], points[j + 4])
      }
    }
    if (points[j] - start >= 1.45) boost = 1
  }
  return { path: out, seconds: dt, carry }
}
export function stations(path: number[], amount = 9) {
  const end = path.length / 5 - 1
  const out = new Set<number>()
  for (let j = 0; j <= amount + 1; j++) out.add(Math.round((end * j) / (amount + 1)))
  return [...out]
}
export function orderAt(l: Line, at: number, command: Order['command'] | 'Clear', value: number) {
  if (
    !Number.isInteger(at) ||
    at < 0 ||
    at >= l.best.path.length / 5 ||
    !Number.isFinite(value) ||
    value < 0.25 ||
    value > 5
  )
    return false
  const existing = l.orders.filter((o) => o.at !== at)
  if (command !== 'Clear') {
    if (existing.length >= 12 || !['Hold', 'Boost', 'Transfer', 'Collect'].includes(command)) return false
    existing.push({ at, command, value })
  }
  l.orders = existing.sort((a, b) => a.at - b.at)
  return true
}
export function nudge(core: Core, id: number, l: Line, at: number, axis: number, amount: number) {
  const trace = l.best.path.slice()
  const len = trace.length / 5
  if (
    !Number.isInteger(at) ||
    at < 1 ||
    at >= len - 1 ||
    !Number.isInteger(axis) ||
    axis < 0 ||
    axis > 2 ||
    !Number.isFinite(amount) ||
    Math.abs(amount) > 0.5
  )
    return false
  for (let j = Math.max(1, at - 6); j <= Math.min(at + 6, len - 2); j++) {
    const weight = 0.5 + 0.5 * Math.cos(((at - j) / 7) * Math.PI)
    trace[j * 5 + 1 + axis] += amount * weight
  }
  const r = getRoute(id)
  if (core.validate(trace, r.blocks[r.finish].at, l.best.seconds)) return false
  for (let j = 0; j < len; j++) {
    if (trace[j * 5 + 2] < -5) return false
    for (const b of r.blocks) {
      if (b.kind !== 'wall') continue
      if (
        Math.abs(trace[j * 5 + 1] - b.at[0]) < b.size[0] / 2 &&
        Math.abs(trace[j * 5 + 3] - b.at[2]) < b.size[1] / 2 &&
        trace[j * 5 + 2] < b.at[1]
      )
        return false
    }
  }
  l.best = { ...l.best, path: trace }
  return true
}
export function branch(s: Progress, id: number, to: number, share: number, threshold: number) {
  const l = s.lines[id]
  if (
    !l ||
    id === to ||
    !Number.isInteger(to) ||
    (!s.lines[to] && to !== -1) ||
    !Number.isFinite(share) ||
    !Number.isFinite(threshold) ||
    share < 0 ||
    share > 0.9 ||
    threshold < 0 ||
    threshold > 1e6
  )
    return false
  // Directed transfers are never fed back into the same calculation. Rather than
  // letting loops appear to generate value, also reject cycles at edit time.
  let next = to
  const seen = new Set([id])
  while (next !== -1) {
    if (seen.has(next) || !s.lines[next]) return false
    seen.add(next)
    next = s.lines[next].to
  }
  l.to = to
  l.share = to === -1 ? 0 : share
  l.threshold = threshold
  return true
}
