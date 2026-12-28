import { Session, idle } from '../game/session'
import { clamp } from '../engine/core'

export const waypoints = (count: number) => Array.from({ length: count }, (_, k) => k + 1)

// A regression driver for the same fixed-step input API as the live game.
// No writes to the player, world, collision buffers, simulation time or wallet.
// Estimate moving-platform intercepts using the current jump and gravity, steer
// towards each landing, then brake. Press jump again for high ledges and gaps.
export function suit(id: number): Record<string, number> {
  if (!id) return {}
  const s = Math.floor(id / 10)
  return {
    sprint: 1,
    double: 1,
    stride: Math.min(6, 1 + s),
    spring: Math.min(4, s + 1),
    response: Math.min(5, 1 + s),
    air: Math.min(6, 1 + s),
    ledge: 1,
    dash: 1,
    brakes: s > 0 ? 2 : 0,
    mantle: s > 0 ? 1 : 0,
    triple: s >= 2 ? 1 : 0,
  }
}
export function go(g: Session, targets = waypoints(g.route.finish), glide = true) {
  const r = g.route,
    p = g.p,
    b = r.blocks,
    c = g.core.controls,
    order = [...targets]
  let air = 0,
    n = 0,
    last = 0
  for (; n < 11000 && !g.result && !g.fallen && order.length; n++) {
    if (g.route !== r) break
    const i = idle()
    const support = p[6] - 1
    if (support >= 0) air = 0
    else air++
    const idx = order[0],
      deck = b[idx],
      v = deck.at
    const speed = c[8] * c[27]
    const calc = (dt: number) => {
      const wave = deck.drift ? Math.sin(((g.time + dt) * Math.PI * 2) / (deck.period || 4)) : 0
      const dx = v[0] + wave * (deck.drift?.[0] || 0) - p[0]
      const dy = v[1] + wave * (deck.drift?.[1] || 0) - p[1]
      const dz = v[2] + wave * (deck.drift?.[2] || 0) - p[2]
      return { dx, dy, dz, d: Math.hypot(dx, dz) }
    }
    let t = 0
    if (support !== idx) {
      const speedY = support >= 0 ? c[9] : p[4]
      for (let k = 0; k < 2; k++)
        t = Math.max(0, (speedY + Math.sqrt(Math.max(0, speedY * speedY - 2 * c[16] * calc(t).dy))) / c[16])
    }
    const { dx, dy, dz, d } = calc(t)
    if (support === idx && d < 1.28 && idx !== r.finish) {
      last = idx
      order.shift()
      continue
    }
    const accel = support < 0 ? c[11] : c[10]
    const targetSpeed = Math.min(speed, Math.sqrt(1.75 * accel * d))
    const tilt = clamp(targetSpeed / speed, 0, 1)
    i.x = (tilt * dx) / Math.max(0.05, d)
    i.z = (tilt * dz) / Math.max(0.05, d)
    i.sprint = true
    i.held = glide || p[4] > 0 || support >= 0
    const off = deck.kind === 'phase' && Math.cos((g.time + t) * 2.1 + idx) < -0.41
    if (support !== idx) {
      if (support >= 0) {
        const at = b[support]
        const edge =
          at.size[1] / 2 - Math.abs(p[2] - at.at[2]) < 0.69 ||
          at.size[0] / 2 - Math.abs(p[0] - at.at[0]) < 0.65
        if (
          support === last &&
          (d < speed * t + 0.22 || edge || !!at.hazard || at.kind === 'phase' || dy > 1.84)
        )
          i.press = true
        else if (support !== last && p[15] > 0.04) i.press = true
      } else if (
        p[4] < 1.0 &&
        air > 24 &&
        (d > t * speed + 0.79 || (off && t < 0.33) || (dy > 0.32 && p[4] <= 0))
      )
        i.press = true
    }
    if (i.press) i.held = true
    g.tick(i)
  }
  return {
    success: !!g.result,
    fallen: g.fallen > 0,
    n,
    now: g.route.id,
    missing: g.missing,
    where: order[0],
    at: g.position.map((v) => +v.toFixed(2)),
    last,
  }
}
