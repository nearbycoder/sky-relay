import type { Input, Session } from '../game/session'
import { clamp, type Notation } from './core'
import type { Viewport, VisualSettings } from './rendering/renderer'
import {
  activePad,
  stickInput,
  padActions,
  NavigationRepeat,
  direction,
  type PadNavigation,
  type PadOperation,
} from './gamepad'

export const bindings = {
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  sprint: 'ShiftLeft',
  dash: 'KeyE',
  dive: 'KeyQ',
  grapple: 'KeyF',
  flight: 'KeyV',
  blink: 'KeyT',
  reverse: 'KeyG',
  launch: 'KeyL',
  restart: 'KeyR',
  upgrades: 'KeyU',
  couriers: 'KeyC',
  map: 'KeyM',
  build: 'KeyB',
  network: 'KeyN',
  recenter: 'KeyZ',
  menu: 'Escape',
  hide: 'KeyH',
}
export type Action = keyof typeof bindings
export type Device = 'keys' | 'pad' | 'touch'
export const pretty = (code: string) =>
  code
    .replace(/^Key|^Digit/, '')
    .replace('ShiftLeft', 'Shift')
    .replace('Arrow', '')
    .replace('Escape', 'Esc')
export interface Options extends VisualSettings {
  sound: boolean
  music: number
  effects: number
  look: number
  invert: boolean
  cap: number
  minimal: boolean
  notation: Notation
  keys: Record<Action, string>
  hints: boolean
  fps: boolean
  assist: boolean
  padLook: number
  deadZone: number
  rumble: boolean
  touchSize: number
  leftHanded: boolean
  touchSprint: boolean
}
export function defaults(): Options {
  return {
    quality: 'Balanced',
    adaptive: true,
    backend: 'Auto',
    motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    fov: 58,
    distance: 8.2,
    trails: true,
    sound: true,
    music: 0.44,
    effects: 0.7,
    look: 0.92,
    invert: false,
    cap: 0,
    minimal: false,
    notation: 'Compact',
    keys: { ...bindings },
    hints: true,
    fps: false,
    assist: false,
    padLook: 1,
    deadZone: 0.14,
    rumble: false,
    touchSize: 1,
    leftHanded: false,
    touchSprint: false,
  }
}
const arrows = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight']
type Pointer = { id: number; x: number; y: number }
const pointing = (e: PointerEvent): Pointer => ({ id: e.pointerId, x: e.clientX, y: e.clientY })
const range = (a: Pointer, b: Pointer) => Math.hypot(a.x - b.x, a.y - b.y)
export class Controls {
  down = new Set<string>()
  edges = new Set<string>()
  drag?: Pointer
  private pinch?: Pointer
  stick?: Pointer & { sx: number; sy: number; range: number }
  private touches = new Map<number, string>()
  lookX = 0
  lookY = 0
  device: Device = matchMedia('(pointer:coarse)').matches ? 'touch' : 'keys'
  get gamepad() {
    return this.device === 'pad'
  }
  private previous: boolean[] = []
  private padIndex = -1
  private padConnected?: Gamepad
  private navigation = new NavigationRepeat()
  private get open() {
    return document.body.classList.contains('open')
  }
  private get joystick() {
    return document.getElementById('stick')!
  }
  private get thumb() {
    return document.getElementById('thumb')!
  }
  capture?: Action
  constructor(
    public view: Viewport,
    public opts: Options,
    private dispatch: (a: string) => void,
    private audio: () => void,
    private nav: PadNavigation,
    private changed: () => void,
  ) {
    document.body.dataset.input = this.device
    window.addEventListener('keydown', (e) => this.onKey(e))
    window.addEventListener('keyup', (e) => {
      if (this.device !== 'keys') return
      this.down.delete(e.code)
      for (const [key, code] of Object.entries(this.opts.keys)) if (code === e.code) this.down.delete(key)
    })
    document.addEventListener('pointerdown', (e) => this.onPointer(e), { capture: true })
    window.addEventListener('pointermove', (e) => this.movePointer(e))
    const release = (e: PointerEvent) => this.releasePointer(e.pointerId)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    document.addEventListener('lostpointercapture', release)
    view.canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    view.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.open) return
        e.preventDefault()
        this.use('keys')
        this.zoom(e.deltaY * 0.008)
      },
      { passive: false },
    )
    window.addEventListener('blur', () => this.clear())
    window.addEventListener('gamepaddisconnected', (e) => {
      if (e.gamepad.index === this.padIndex) this.disconnect()
    })
  }
  private use(device: Device) {
    if (this.device === device) return
    this.clear()
    this.device = device
    document.body.dataset.input = device
    this.changed()
    if (this.gamepad && this.open) this.nav.perform('refresh')
  }
  private onKey(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    this.use('keys')
    if (this.capture) {
      e.preventDefault()
      this.dispatch('key:' + e.code)
      return
    }
    const editable =
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement
    if (editable) {
      if (e.code === 'Escape') {
        e.preventDefault()
        this.dispatch('menu')
      }
      return
    }
    if (
      this.open &&
      (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) &&
      (e.code === 'Space' || e.code === 'Enter')
    )
      return
    if (e.code === 'Enter' && this.open) {
      e.preventDefault()
      this.dispatch('enter')
      return
    }
    if (arrows.includes(e.code)) {
      e.preventDefault()
      if (this.open) this.nav.perform(e.code.slice(5).toLowerCase() as PadOperation)
      else this.down.add(e.code)
      return
    }
    const a = (Object.keys(this.opts.keys) as Action[]).find((k) => this.opts.keys[k] === e.code)
    if (!a) return
    e.preventDefault()
    this.audio()
    this.press(a)
  }
  private press(a: Action) {
    this.down.add(a)
    this.edges.add(a)
    this.dispatch(a)
  }
  private onPointer(e: PointerEvent) {
    if (e.button > 2) return
    const target = e.target as HTMLElement
    const button = target.closest<HTMLElement>('[data-touch]')
    const mobile = !!button || e.pointerType === 'touch' || e.pointerType === 'pen'
    this.use(mobile ? 'touch' : 'keys')
    if (this.open) return
    const canvas = this.view.canvas
    if (!button && target !== canvas) return
    e.preventDefault()
    this.audio()
    const pointer = pointing(e)
    if (!mobile && e.button === 1) {
      this.dispatch('recenter')
      return
    }
    if (!mobile && e.button === 2) {
      this.edges.add('dash')
      return
    }
    const name = button?.dataset.touch
    const side = this.opts.leftHanded ? 1 - e.clientX / innerWidth : e.clientX / innerWidth
    if (
      mobile &&
      (name === 'stick' || (!button && !this.stick && side < 0.44 && e.clientY > innerHeight * 0.49))
    ) {
      if (this.stick) return
      const base = this.joystick
      let rect = base.getBoundingClientRect()
      if (!button) {
        const x = clamp(pointer.x, rect.width * 0.54, innerWidth - rect.width * 0.54)
        const y = clamp(pointer.y, innerHeight * 0.5, innerHeight - rect.height * 0.53)
        base.style.translate =
          (x - rect.x - rect.width / 2) * (this.opts.leftHanded ? -1 : 1) +
          'px ' +
          (y - rect.y - rect.height / 2) +
          'px'
        rect = base.getBoundingClientRect()
      }
      ;(button ?? canvas).setPointerCapture(pointer.id)
      this.stick = {
        id: pointer.id,
        x: rect.x + rect.width / 2,
        y: rect.y + rect.height / 2,
        sx: 0,
        sy: 0,
        range: rect.width * 0.332,
      }
      base.classList.add('held')
      this.movePointer(e)
    } else if (button && name) {
      button.setPointerCapture(pointer.id)
      button.classList.add('held')
      this.touches.set(pointer.id, name)
      if (name === 'restart' || name === 'recenter') {
        this.dispatch(name)
        return
      }
      this.down.add(name)
      this.edges.add(name)
    } else {
      canvas.setPointerCapture(pointer.id)
      if (mobile && this.drag) this.pinch = pointer
      else this.drag = pointer
    }
  }
  private movePointer(e: PointerEvent) {
    const d = this.drag,
      p = this.pinch,
      a = this.stick
    if (d && p && (d.id === e.pointerId || p.id === e.pointerId)) {
      const before = range(d, p)
      Object.assign(d.id === e.pointerId ? d : p, pointing(e))
      this.zoom((before - range(d, p)) * 0.022)
    } else if (d?.id === e.pointerId) {
      const sensitivity = this.opts.look * (e.pointerType === 'touch' ? 1.62 : 1)
      this.orbit((e.clientX - d.x) * sensitivity, (e.clientY - d.y) * sensitivity)
      d.x = e.clientX
      d.y = e.clientY
    }
    if (a?.id === e.pointerId) {
      const [x, y] = stickInput((e.clientX - a.x) / a.range, (e.clientY - a.y) / a.range, 0.095, 1.12)
      a.sx = x
      a.sy = y
      this.thumb.style.transform =
        'translate(' +
        x * a.range * 0.89 * (this.opts.leftHanded ? -1 : 1) +
        'px,' +
        y * a.range * 0.89 +
        'px)'
    }
  }
  private releasePointer(id: number) {
    if (id === this.drag?.id) {
      this.drag = this.pinch
      this.pinch = undefined
    }
    if (id === this.pinch?.id) this.pinch = undefined
    if (id === this.stick?.id) {
      this.stick = undefined
      this.thumb.style.transform = 'none'
      this.joystick.style.removeProperty('translate')
      this.joystick.classList.remove('held')
    }
    const name = this.touches.get(id)
    if (!name) return
    this.touches.delete(id)
    if (![...this.touches.values()].includes(name)) {
      this.down.delete(name)
      document.querySelector('[data-touch="' + name + '"]')?.classList.remove('held')
    }
  }
  private zoom(amount: number) {
    this.view.radius = clamp(this.view.radius + amount, 4.6, 13.4)
  }
  orbit(x: number, y: number) {
    if (Math.abs(x) + Math.abs(y) > 0.2) this.steeringDelay = 1.5
    this.view.yaw -= x * 0.006
    this.view.pitch = clamp(this.view.pitch + y * (this.opts.invert ? -1 : 1) * 0.004, -0.14, 1.28)
  }
  clear() {
    if (this.stick) this.releasePointer(this.stick.id)
    for (const id of this.touches.keys()) this.releasePointer(id)
    this.down.clear()
    this.edges.clear()
    this.drag = undefined
    this.pinch = undefined
    this.lookX = 0
    this.lookY = 0
    this.navigation.clear()
  }
  private disconnect() {
    this.previous = []
    this.padIndex = -1
    this.padConnected = undefined
    if (this.gamepad) this.use(matchMedia('(pointer:coarse)').matches ? 'touch' : 'keys')
  }
  private lastBuzz = 0
  feedback(cue: string) {
    const motor = this.padConnected?.vibrationActuator
    if (!this.gamepad || !this.opts.rumble || !motor?.playEffect) return
    const big = ['finish', 'best', 'ascend', 'secret'].includes(cue)
    const medium = ['double', 'boost', 'dash', 'fall'].includes(cue)
    const now = performance.now()
    if (!big && ((!medium && cue !== 'jump') || now - this.lastBuzz < 130)) return
    this.lastBuzz = now
    void motor
      .playEffect('dual-rumble', {
        duration: big ? 160 : medium ? 84 : 43,
        strongMagnitude: big ? 0.36 : medium ? 0.17 : 0,
        weakMagnitude: big ? 0.55 : medium ? 0.32 : 0.16,
      })
      .catch(() => {})
  }
  pad(dt: number) {
    if (!navigator.getGamepads) return
    let pad: Gamepad | undefined
    try {
      pad = activePad(navigator.getGamepads(), this.padIndex)
    } catch {
      return
    }
    if (!pad) {
      if (this.padIndex >= 0) this.disconnect()
      return
    }
    if (pad.index !== this.padIndex) {
      if (this.gamepad) this.clear()
      this.previous = []
      this.padIndex = pad.index
    }
    this.padConnected = pad
    const pressed = pad.buttons.map((b) => b.pressed || b.value > 0.55)
    const just = (n: number) => pressed[n] && !this.previous[n]
    const [x, y] = stickInput(pad.axes[0], pad.axes[1], this.opts.deadZone, 1.14)
    const [rx, ry] = stickInput(pad.axes[2], pad.axes[3], this.opts.deadZone, 1.52)
    const changed = pressed.some((v, i) => v && !this.previous[i])
    if (changed || Math.max(Math.abs(x), Math.abs(y), Math.abs(rx), Math.abs(ry)) > 0.075) this.use('pad')
    if (this.gamepad) {
      if (changed) this.audio()
      if (this.open) {
        if (this.capture) {
          if (just(1) || just(9)) this.dispatch('key:Escape')
        } else if (just(1)) this.nav.perform('back')
        else if (just(9)) this.nav.perform('start')
        else if (just(0)) this.nav.perform('accept', pressed[2])
        else if (just(4) || just(5)) this.nav.perform(just(4) ? 'prev' : 'next')
        else if (just(6) || just(7)) this.nav.perform('switch', just(7))
        else if (just(11)) this.nav.perform('zoom')
        else {
          const d = pressed[12]
            ? 'up'
            : pressed[13]
              ? 'down'
              : pressed[14]
                ? 'left'
                : pressed[15]
                  ? 'right'
                  : direction(x, y)
          const move = this.navigation.update(d, dt)
          if (move) this.nav.perform(move, pressed[2])
          this.nav.analog(rx, ry, Number(!!pressed[3]) - Number(!!pressed[2]), dt)
        }
      } else {
        this.lookX = x
        this.lookY = y
        if (rx || ry) this.orbit(rx * dt * 498 * this.opts.padLook, ry * dt * 447 * this.opts.padLook)
        for (let i = 0; i < padActions.length; i++) {
          const a = padActions[i]
          if (!pressed[i]) this.down.delete(a)
          if (!just(i)) continue
          if (i === 15 && pressed[4]) this.edges.add('reverse')
          else if (i === 14 && document.querySelector('#reward:not([hidden]) [data-act="rerun"]'))
            this.dispatch('rerun')
          else this.press(a)
          if (this.open) break
        }
      }
    }
    this.previous = pressed
  }
  private steeringDelay = 0
  steer(g: Session, dt: number) {
    this.steeringDelay -= dt
    if (
      !this.opts.assist ||
      this.drag ||
      this.steeringDelay > 0 ||
      this.down.has('ArrowLeft') ||
      this.down.has('ArrowRight') ||
      g.exploring
    )
      return
    if (!this.down.has('forward') && this.lookY >= -0.4 && (this.stick?.sy ?? 0) >= -0.4) return
    const i = g.p[6] - 1
    if (i < 0 || i >= g.route.finish || (i === 0 && g.route.id % 10 !== 0) || g.p[15] < 0.08) return
    const to = g.route.blocks[i + 1].at
    const angle = Math.atan2(g.p[0] - to[0], g.p[2] - to[2])
    const diff = Math.atan2(Math.sin(angle - this.view.yaw), Math.cos(angle - this.view.yaw))
    if (Math.abs(diff) < 1.3) this.view.yaw += diff * (1 - Math.exp(-dt * 2.62))
  }
  read(dt: number): Input {
    const is = (action: string) => this.down.has(action)
    this.view.yaw += (+is('ArrowLeft') - +is('ArrowRight')) * dt * 2.33
    this.view.pitch = clamp(this.view.pitch + (+is('ArrowDown') - +is('ArrowUp')) * dt * 1.5, -0.14, 1.28)
    const a = this.view.yaw,
      cos = Math.cos(a),
      sin = Math.sin(a)
    const x = +is('right') - +is('left') + (this.stick?.sx ?? this.lookX),
      z = +is('back') - +is('forward') + (this.stick?.sy ?? this.lookY)
    const len = Math.max(1, Math.hypot(x, z))
    const edge = (key: string) => this.edges.has(key)
    const sprint = is('sprint') || (!!this.stick && this.opts.touchSprint && Math.hypot(x, z) > 0.94)
    const input: Input = {
      x: (x * cos + z * sin) / len,
      z: (-x * sin + z * cos) / len,
      lookX: -sin,
      lookZ: -cos,
      press: edge('jump'),
      held: is('jump'),
      sprint,
      dash: edge('dash'),
      dive: edge('dive'),
      grapple: edge('grapple'),
      flight: is('flight'),
      blink: edge('blink'),
      reverse: edge('reverse'),
      launch: edge('launch'),
    }
    this.edges.clear()
    return input
  }
}
