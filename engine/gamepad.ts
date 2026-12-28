import { clamp } from './core'
import type { Action } from './input'

// W3C standard gamepad order, with Xbox labels. A radial dead zone avoids
// sudden jumps from rest and preserves slow diagonal movement on both sticks.
export const padActions: readonly Action[] = [
  'jump',
  'dash',
  'grapple',
  'upgrades',
  'sprint',
  'dive',
  'flight',
  'blink',
  'map',
  'menu',
  'recenter',
  'network',
  'couriers',
  'build',
  'restart',
  'launch',
]
export const padLabels = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'View',
  'Menu',
  'LS',
  'RS',
  'Up',
  'Down',
  'Left',
  'Right',
]
export const padLabel = (name: Action) =>
  name === 'reverse' ? 'LB+Right' : (padLabels[padActions.indexOf(name)] ?? 'LS')
export type Direction = 'up' | 'down' | 'left' | 'right'
export type PadOperation =
  Direction | 'next' | 'prev' | 'accept' | 'back' | 'start' | 'zoom' | 'switch' | 'refresh'
export type PadNavigation = {
  perform: (op: PadOperation, fast?: boolean) => void
  analog: (x: number, y: number, delta: number, dt: number) => void
}
export function stickInput(rawX = 0, rawY = 0, dead = 0.14, exponent = 1) {
  const length = Math.hypot(rawX, rawY)
  if (!Number.isFinite(length) || length <= dead) return [0, 0] as const
  // Full speed just inside the mechanical stop on worn analog sticks.
  const strength = clamp((length - dead) / (0.965 - dead), 0, 1) ** exponent
  return [(rawX * strength) / length, (rawY * strength) / length] as const
}
export function direction(x: number, y: number): Direction | undefined {
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.48) return
  return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down'
}
export function activePad(pads: readonly (Gamepad | null)[], last: number) {
  const connected = pads.filter(
    (p): p is Gamepad => !!p && p.connected !== false && p.axes.length >= 2 && p.buttons.length >= 4,
  )
  const busy = (p: Gamepad) =>
    p.buttons.some((v) => v.pressed || v.value > 0.55) || p.axes.slice(0, 4).some((v) => Math.abs(v) > 0.23)
  const previous = connected.find((p) => p.index === last)
  return previous && busy(previous) ? previous : (connected.find(busy) ?? previous ?? connected[0])
}
export class NavigationRepeat {
  private last: Direction | undefined
  private wait = 0
  clear() {
    this.last = undefined
    this.wait = 0
  }
  update(d: Direction | undefined, dt: number) {
    this.wait -= dt
    if (!d) {
      this.clear()
      return
    }
    if (d === this.last && this.wait > 0) return
    this.wait = d === this.last ? 0.116 : 0.372
    this.last = d
    return d
  }
}
